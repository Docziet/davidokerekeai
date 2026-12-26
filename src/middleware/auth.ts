import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles, actionLogs } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: typeof profiles.$inferSelect;
  isOwner?: boolean;
}

export function getOwnerEmail(): string {
  return (process.env['OWNER_EMAIL'] || 'docziet@gmail.com').trim().toLowerCase();
}

export function isOwnerEmail(email: string | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getOwnerEmail();
}

export async function syncProfileForAuthUser(decoded: DecodedIdToken) {
  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email) {
    throw new Error('Verified account is missing an email address.');
  }
  const owner = isOwnerEmail(email);
  const role = owner ? 'owner' : 'visitor';

  const existingByEmail = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, email))
    .limit(1);

  if (existingByEmail[0]) {
    // Re-link seeded owner placeholder UID to the real verified Firebase UID on first login.
    const row = existingByEmail[0];
    if (row.uid !== decoded.uid || (owner && row.role !== 'owner')) {
      const [updated] = await db
        .update(profiles)
        .set({
          uid: decoded.uid,
          role,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, row.id))
        .returning();
      return updated;
    }
    return row;
  }

  const displayName = decoded.name?.trim() || email.split('@')[0] || 'User';
  const [inserted] = await db
    .insert(profiles)
    .values({
      uid: decoded.uid,
      email,
      fullName: displayName,
      displayName,
      role,
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        role,
        updatedAt: new Date(),
      },
    })
    .returning();

  return inserted;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty bearer token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.isOwner = isOwnerEmail(decoded.email);
    req.profile = await syncProfileForAuthUser(decoded);
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireOwner = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  await requireAuth(req, res, async () => {
    if (!req.isOwner || req.profile?.role !== 'owner') {
      try {
        await db.insert(actionLogs).values({
          ownerId: req.profile?.id ?? null,
          actorEmail: req.user?.email ?? 'unknown',
          actorRole: req.profile?.role ?? 'visitor',
          environment: 'private',
          action: `access_denied:${req.method} ${req.path}`,
          resourceType: 'private_route',
          resourceId: req.path,
          outcome: 'denied',
          details: { reason: 'Non-owner attempted to access private digital twin resource' },
        });
      } catch {
        // Ignore secondary audit logging failure during 403 rejection
      }
      res.status(403).json({
        error: 'Forbidden: Only the authorized owner can access the private digital twin workspace.',
      });
      return;
    }
    next();
  });
};
