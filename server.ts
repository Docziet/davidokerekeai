import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import path from 'path';
import { fileURLToPath } from 'url';

import { closePool, db } from './src/db/index.ts';
import { isOriginAllowed, parseAllowedOrigins } from './src/server/config/cors.ts';
import {
  actionLogs,
  actionRequests,
  contacts,
  conversations,
  documentChunks,
  documents,
  integrations,
  knowledgeEntries,
  memories,
  messages,
  permissions,
  profiles,
  projects,
  tasks,
  usageLogs,
  userPreferences,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { requireAuth, requireOwner, type AuthRequest } from './src/middleware/auth.ts';
import { getPrimaryOwnerProfile, runTwinChat } from './src/server/ai/engine.ts';
import { getAIProvider } from './src/server/ai/gemini-provider.ts';
import { chunkText } from './src/server/storage/document-chunker.ts';
import { getStorageAdapter } from './src/server/storage/adapter.ts';
import {
  createActionRequest,
  decideActionRequest,
  logAuditEvent,
} from './src/server/actions/engine.ts';
import { verifyTwilioSignature } from './src/server/messaging/twilio-signature.ts';
import {
  getTwilioConfigStatus,
  handleInboundWhatsAppMessage,
} from './src/server/messaging/whatsapp.ts';
import { KNOWLEDGE_CATEGORIES, PROJECT_IMAGES } from './src/shared/constants.ts';
import {
  extractKnowledgeDraftsWithAI,
  fetchSyncSourceContent,
  isSourceDueForSync,
  validatePublicSyncUrl,
  type SyncCadence,
  type SyncSource,
  type SyncSourceKind,
} from './src/server/sync/source-sync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Basic security headers (avoiding X-Frame-Options so AI Studio iframe preview works smoothly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Strict allowlist CORS for hybrid hosting (e.g., Vercel frontend -> Cloud Run backend)
const isProdRuntime = process.env['NODE_ENV'] === 'production';
const allowedCorsOrigins = parseAllowedOrigins(process.env['CORS_ORIGINS'], [
  'https://ai.davidokereke.com.ng',
  ...(process.env['APP_URL'] ? [process.env['APP_URL']] : []),
]);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Vary', 'Origin');
    if (isOriginAllowed(origin, allowedCorsOrigins, !isProdRuntime)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Max-Age', '86400');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));

// Rate limits
const publicChatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment before sending another message.' },
});

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many inquiries submitted. Please try again later.' },
});

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

// Lazy seed middleware strictly on API entrypoints (zero startup DB probe)
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureDatabaseSeeded();
  } catch (err) {
    console.error('Seed check failed:', err);
  }
  next();
});

// Safe error helper
function sendError(res: Response, status: number, message: string, err?: unknown) {
  if (err) console.error(message, err);
  res.status(status).json({ error: message });
}

// ============================================================================
// HEALTH & AUTH STATUS
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'davidokereke-ai',
    mode: process.env['API_ONLY'] === 'true' ? 'api-only' : 'unified',
  });
});

app.get('/api/health/db', async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    sendError(res, 503, 'Database connectivity check failed.', err);
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    res.json({
      user: {
        uid: req.user!.uid,
        email: req.user!.email,
        name: req.user!.name ?? profile.displayName,
        role: profile.role,
        isOwner: Boolean(req.isOwner),
        profileId: profile.id,
        avatarUrl: profile.avatarUrl || PROJECT_IMAGES.davidPortrait,
      },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to fetch current user profile.', err);
  }
});

// ============================================================================
// PUBLIC DIGITAL REPRESENTATIVE ENDPOINTS (strictly visibility = 'public')
// ============================================================================

app.get('/api/public/profile', async (_req, res) => {
  try {
    const owner = await getPrimaryOwnerProfile();
    if (!owner) {
      res.status(404).json({ error: 'Public profile is not initialized yet.' });
      return;
    }

    const publicProjects = await db
      .select({
        id: projects.id,
        slug: projects.slug,
        name: projects.name,
        tagline: projects.tagline,
        description: projects.description,
        category: projects.category,
        status: projects.status,
        role: projects.role,
        timeline: projects.timeline,
        techStack: projects.techStack,
        highlights: projects.highlights,
        url: projects.url,
        repoUrl: projects.repoUrl,
        imageUrl: projects.imageUrl,
      })
      .from(projects)
      .where(eq(projects.visibility, 'public'))
      .orderBy(asc(projects.sortOrder), desc(projects.updatedAt));

    const publicKnowledge = await db
      .select({
        id: knowledgeEntries.id,
        category: knowledgeEntries.category,
        title: knowledgeEntries.title,
        summary: knowledgeEntries.summary,
        content: knowledgeEntries.content,
        recordedDate: knowledgeEntries.recordedDate,
        source: knowledgeEntries.source,
      })
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.visibility, 'public'), eq(knowledgeEntries.isOutdated, false)))
      .orderBy(asc(knowledgeEntries.category));

    const prefs = (
      await db
        .select({ publicGreeting: userPreferences.publicGreeting })
        .from(userPreferences)
        .where(eq(userPreferences.ownerId, owner.id))
        .limit(1)
    )[0];

    // Explicitly pick ONLY safe public profile columns — never return email or internal UID
    res.json({
      profile: {
        fullName: owner.fullName,
        displayName: owner.displayName,
        headline: owner.headline,
        bio: owner.bio,
        location: owner.location,
        education: owner.education,
        avatarUrl: owner.avatarUrl || PROJECT_IMAGES.davidPortrait,
        portfolioUrl: owner.portfolioUrl,
        githubUrl: owner.githubUrl,
        linkedinUrl: owner.linkedinUrl,
        publicDisclosure:
          owner.personalityConfig?.publicDisclosure ??
          'You are interacting with DavidOkereke AI, the digital representation of David Okereke Chidozie — not David himself.',
        publicGreeting:
          prefs?.publicGreeting ??
          "Hello — I'm DavidOkereke AI, the digital representation of David Okereke Chidozie.",
      },
      projects: publicProjects,
      knowledge: publicKnowledge,
    });
  } catch (err) {
    sendError(res, 500, 'Unable to load public profile.', err);
  }
});

const chatBodySchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(3000),
  conversationId: z.string().uuid().optional(),
  visitorName: z.string().trim().max(80).optional(),
});

app.post('/api/public/chat', publicChatLimiter, async (req, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat payload' });
    return;
  }

  try {
    const result = await runTwinChat({
      environment: 'public',
      channel: 'web',
      userMessage: parsed.data.message,
      conversationId: parsed.data.conversationId,
      visitorName: parsed.data.visitorName || 'Web Visitor',
    });
    res.json(result);
  } catch (err) {
    sendError(res, 502, 'AI service is temporarily unavailable. Please verify GEMINI_API_KEY in Secrets.', err);
  }
});

app.post('/api/public/chat/stream', publicChatLimiter, async (req, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat payload' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runTwinChat({
      environment: 'public',
      channel: 'web',
      userMessage: parsed.data.message,
      conversationId: parsed.data.conversationId,
      visitorName: parsed.data.visitorName || 'Web Visitor',
      onDelta: (text) => sendEvent('delta', { text }),
    });
    sendEvent('done', result);
    res.end();
  } catch (err) {
    console.error('Public stream error:', err);
    sendEvent('error', {
      error: err instanceof Error ? err.message : 'Unable to generate response right now.',
    });
    res.end();
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required').max(160),
  organization: z.string().trim().max(120).optional(),
  inquiryType: z.enum(['collaboration', 'recruiting', 'business', 'mentorship', 'general']).default('collaboration'),
  message: z.string().trim().min(10, 'Please share a few details about your inquiry').max(2500),
});

app.post('/api/public/contact', contactLimiter, async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid inquiry' });
    return;
  }

  try {
    const owner = await getPrimaryOwnerProfile();
    const [created] = await db
      .insert(contacts)
      .values({
        ownerId: owner?.id ?? null,
        name: parsed.data.name,
        email: parsed.data.email,
        organization: parsed.data.organization ?? '',
        inquiryType: parsed.data.inquiryType,
        message: parsed.data.message,
        source: 'public_web',
        isAuthorizedPrivate: false,
        status: 'new',
      })
      .returning({ id: contacts.id, createdAt: contacts.createdAt });

    await logAuditEvent({
      ownerId: owner?.id ?? null,
      actorEmail: parsed.data.email,
      actorRole: 'visitor',
      environment: 'public',
      action: 'public_inquiry_submitted',
      resourceType: 'contacts',
      resourceId: created.id,
      outcome: 'success',
      details: { inquiryType: parsed.data.inquiryType },
    });

    res.status(201).json({ id: created.id, message: 'Thank you. Your inquiry has been recorded for David to review.' });
  } catch (err) {
    sendError(res, 500, 'Could not submit inquiry right now.', err);
  }
});

// ============================================================================
// TWILIO WHATSAPP WEBHOOK (strict signature verification when token configured)
// ============================================================================

app.post('/api/webhooks/twilio/whatsapp', webhookLimiter, async (req, res) => {
  try {
    const authToken = process.env['TWILIO_AUTH_TOKEN'] ?? '';
    const signature = req.headers['x-twilio-signature'];
    const signatureStr = typeof signature === 'string' ? signature : undefined;

    if (!authToken) {
      res.status(503).json({
        error: 'Twilio WhatsApp webhook is ready, but TWILIO_AUTH_TOKEN is not configured in server secrets.',
      });
      return;
    }

    const configuredWebhookBase = (process.env['PUBLIC_WEBHOOK_BASE_URL'] ?? '').trim().replace(/\/+$/, '');
    const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const fullUrl = configuredWebhookBase
      ? `${configuredWebhookBase}${req.originalUrl}`
      : `${proto}://${host}${req.originalUrl}`;

    const bodyParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.body ?? {})) {
      bodyParams[k] = typeof v === 'string' ? v : String(v ?? '');
    }

    if (!verifyTwilioSignature(authToken, signatureStr, fullUrl, bodyParams)) {
      await logAuditEvent({
        actorEmail: bodyParams['From'] ?? 'unknown',
        actorRole: 'unverified',
        environment: 'whatsapp_public',
        action: 'twilio_signature_rejected',
        resourceType: 'webhook',
        outcome: 'denied',
      });
      res.status(403).send('Forbidden: Invalid Twilio signature');
      return;
    }

    const from = bodyParams['From'] ?? '';
    const to = bodyParams['To'] ?? '';
    const body = (bodyParams['Body'] ?? '').trim();
    const profileName = bodyParams['ProfileName'] ?? '';
    const messageSid = bodyParams['MessageSid'] ?? '';

    if (!from || !body) {
      res.status(400).send('Bad Request: Missing From or Body');
      return;
    }

    const result = await handleInboundWhatsAppMessage({
      from,
      to,
      body,
      profileName,
      messageSid,
    });

    res.setHeader('Content-Type', 'text/xml');
    res.send(result.twiml);
  } catch (err) {
    console.error('Twilio webhook processing error:', err);
    res.status(500).send('Internal Server Error');
  }
});

// ============================================================================
// PRIVATE OWNER ROUTES (requireOwner = verified Firebase token + owner email)
// ============================================================================

app.get('/api/private/dashboard', requireOwner, async (req: AuthRequest, res) => {
  try {
    const ownerId = req.profile!.id;
    const [
      knowledgeRows,
      memoryRows,
      projectRows,
      taskRows,
      actionRows,
      convRows,
      contactRows,
      usageRows,
      docRows,
      prefsRows,
    ] = await Promise.all([
      db.select({ id: knowledgeEntries.id, visibility: knowledgeEntries.visibility, verified: knowledgeEntries.verified, isOutdated: knowledgeEntries.isOutdated }).from(knowledgeEntries).where(eq(knowledgeEntries.ownerId, ownerId)),
      db.select({ id: memories.id, layer: memories.layer, visibility: memories.visibility, isConflict: memories.isConflict }).from(memories).where(and(eq(memories.ownerId, ownerId), isNull(memories.supersededById))),
      db.select().from(projects).where(eq(projects.ownerId, ownerId)).orderBy(asc(projects.sortOrder), desc(projects.updatedAt)),
      db.select().from(tasks).where(eq(tasks.ownerId, ownerId)).orderBy(desc(tasks.updatedAt)).limit(10),
      db.select().from(actionRequests).where(eq(actionRequests.ownerId, ownerId)).orderBy(desc(actionRequests.createdAt)).limit(10),
      db.select().from(conversations).orderBy(desc(conversations.updatedAt)).limit(12),
      db.select().from(contacts).orderBy(desc(contacts.createdAt)).limit(10),
      db.select().from(usageLogs).orderBy(desc(usageLogs.createdAt)).limit(50),
      db.select({ id: documents.id, status: documents.status, chunkCount: documents.chunkCount }).from(documents).where(eq(documents.ownerId, ownerId)),
      db.select().from(userPreferences).where(eq(userPreferences.ownerId, ownerId)).limit(1),
    ]);

    const totalTokens = usageRows.reduce((acc, r) => acc + (r.totalTokens ?? 0), 0);
    const pendingActions = actionRows.filter((a) => a.status === 'pending').length;

    res.json({
      profile: req.profile,
      preferences: prefsRows[0] ?? null,
      stats: {
        knowledgeTotal: knowledgeRows.length,
        knowledgePublic: knowledgeRows.filter((k) => k.visibility === 'public').length,
        knowledgePrivate: knowledgeRows.filter((k) => k.visibility === 'private').length,
        memoriesTotal: memoryRows.length,
        memoriesPermanent: memoryRows.filter((m) => m.layer === 'permanent').length,
        memoriesWorking: memoryRows.filter((m) => m.layer === 'working').length,
        memoriesEpisodic: memoryRows.filter((m) => m.layer === 'episodic').length,
        memoriesConflicts: memoryRows.filter((m) => m.isConflict).length,
        projectsTotal: projectRows.length,
        tasksOpen: taskRows.filter((t) => t.status !== 'done').length,
        pendingActions,
        documentsTotal: docRows.length,
        documentChunksTotal: docRows.reduce((acc, d) => acc + (d.chunkCount ?? 0), 0),
        totalTokens,
        inquiriesNew: contactRows.filter((c) => c.status === 'new').length,
        conversationsTotal: convRows.length,
      },
      recentConversations: convRows,
      projects: projectRows,
      tasks: taskRows,
      pendingActionItems: actionRows.filter((a) => a.status === 'pending'),
      recentUsage: usageRows.slice(0, 15).reverse(),
      recentInquiries: contactRows,
      integrationsStatus: {
        geminiConfigured: getAIProvider().isConfigured(),
        twilio: getTwilioConfigStatus(),
        storageDriver: getStorageAdapter().providerName,
        gcsConfigured: Boolean(process.env['GCS_BUCKET_NAME']),
      },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load dashboard overview.', err);
  }
});

// Private Chat (JSON & SSE Stream)
app.post('/api/private/chat/stream', requireOwner, async (req: AuthRequest, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat payload' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runTwinChat({
      environment: 'private',
      channel: 'web',
      userMessage: parsed.data.message,
      conversationId: parsed.data.conversationId,
      ownerId: req.profile!.id,
      onDelta: (text) => sendEvent('delta', { text }),
    });
    sendEvent('done', result);
    res.end();
  } catch (err) {
    console.error('Private chat stream error:', err);
    sendEvent('error', {
      error: err instanceof Error ? err.message : 'Unable to reach AI engine.',
    });
    res.end();
  }
});

// Conversations History
app.get('/api/private/conversations', requireOwner, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(conversations)
      .orderBy(desc(conversations.updatedAt))
      .limit(100);
    res.json({ conversations: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load conversation history.', err);
  }
});

app.get('/api/private/conversations/:id/messages', requireOwner, async (req, res) => {
  try {
    const convId = String(req.params['id'] ?? '');
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(asc(messages.createdAt));
    res.json({ messages: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load conversation messages.', err);
  }
});

app.delete('/api/private/conversations/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const convId = String(req.params['id'] ?? '');
    await db.delete(conversations).where(eq(conversations.id, convId));
    await logAuditEvent({
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      actorRole: 'owner',
      environment: 'private',
      action: 'conversation_deleted',
      resourceType: 'conversations',
      resourceId: convId,
      outcome: 'success',
    });
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete conversation.', err);
  }
});

// Knowledge Base CRUD + auto-embedding
const knowledgeSchema = z.object({
  category: z.enum(KNOWLEDGE_CATEGORIES),
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(5).max(8000),
  summary: z.string().trim().max(400).optional(),
  visibility: z.enum(['public', 'private']).default('private'),
  source: z.string().trim().max(160).default('Owner manual entry'),
  verified: z.boolean().default(true),
  isOutdated: z.boolean().default(false),
  recordedDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(12).optional(),
});

app.get('/api/private/knowledge', requireOwner, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: knowledgeEntries.id,
        category: knowledgeEntries.category,
        title: knowledgeEntries.title,
        content: knowledgeEntries.content,
        summary: knowledgeEntries.summary,
        visibility: knowledgeEntries.visibility,
        source: knowledgeEntries.source,
        verified: knowledgeEntries.verified,
        isOutdated: knowledgeEntries.isOutdated,
        recordedDate: knowledgeEntries.recordedDate,
        tags: knowledgeEntries.tags,
        hasEmbedding: knowledgeEntries.embedding,
        updatedAt: knowledgeEntries.updatedAt,
      })
      .from(knowledgeEntries)
      .where(eq(knowledgeEntries.ownerId, req.profile!.id))
      .orderBy(asc(knowledgeEntries.category), desc(knowledgeEntries.updatedAt));

    res.json({
      entries: rows.map((r) => ({ ...r, hasEmbedding: Boolean(r.hasEmbedding) })),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load knowledge entries.', err);
  }
});

app.post('/api/private/knowledge', requireOwner, async (req: AuthRequest, res) => {
  const parsed = knowledgeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid knowledge entry' });
    return;
  }

  try {
    const embedding = await getAIProvider().embedText(`${parsed.data.title}\n${parsed.data.content}`);
    const [created] = await db
      .insert(knowledgeEntries)
      .values({
        ownerId: req.profile!.id,
        category: parsed.data.category,
        title: parsed.data.title,
        content: parsed.data.content,
        summary: parsed.data.summary ?? parsed.data.content.slice(0, 140),
        visibility: parsed.data.visibility,
        source: parsed.data.source,
        verified: parsed.data.verified,
        isOutdated: parsed.data.isOutdated,
        recordedDate: parsed.data.recordedDate ?? new Date().toISOString().slice(0, 10),
        tags: parsed.data.tags ?? [],
        embedding: embedding ?? undefined,
      })
      .returning();

    await logAuditEvent({
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      actorRole: 'owner',
      environment: 'private',
      action: 'knowledge_created',
      resourceType: 'knowledge_entries',
      resourceId: created.id,
      outcome: 'success',
      details: { visibility: created.visibility, category: created.category, embedded: Boolean(embedding) },
    });

    res.status(201).json({ entry: { ...created, hasEmbedding: Boolean(embedding), embedding: undefined } });
  } catch (err) {
    sendError(res, 500, 'Failed to create knowledge entry.', err);
  }
});

app.patch('/api/private/knowledge/:id', requireOwner, async (req: AuthRequest, res) => {
  const parsed = knowledgeSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload' });
    return;
  }

  try {
    const id = String(req.params['id'] ?? '');
    const updates: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.content || parsed.data.title) {
      const emb = await getAIProvider().embedText(
        `${parsed.data.title ?? ''}\n${parsed.data.content ?? ''}`
      );
      if (emb) updates['embedding'] = emb;
    }

    const [updated] = await db
      .update(knowledgeEntries)
      .set(updates)
      .where(and(eq(knowledgeEntries.id, id), eq(knowledgeEntries.ownerId, req.profile!.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Knowledge entry not found.' });
      return;
    }
    res.json({ entry: { ...updated, embedding: undefined } });
  } catch (err) {
    sendError(res, 500, 'Failed to update knowledge entry.', err);
  }
});

app.delete('/api/private/knowledge/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    await db
      .delete(knowledgeEntries)
      .where(and(eq(knowledgeEntries.id, id), eq(knowledgeEntries.ownerId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete knowledge entry.', err);
  }
});

// Periodic Knowledge Sync Sources (LinkedIn, Portfolio, GitHub, Websites)
const SYNC_PROVIDER_KEY = 'knowledge_sync_sources';

const syncSourceInputSchema = z.object({
  label: z.string().trim().min(2).max(80),
  kind: z.enum(['portfolio', 'github', 'linkedin', 'website']),
  url: z.string().trim().min(8).max(300),
  cadence: z.enum(['manual', 'weekly', 'monthly']).default('weekly'),
  defaultVisibility: z.enum(['public', 'private']).default('public'),
  enabled: z.boolean().default(true),
});

function buildDefaultSyncSources(profile: {
  portfolioUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
}): SyncSource[] {
  const defaults: SyncSource[] = [];
  if (profile.portfolioUrl) {
    defaults.push({
      id: 'src-portfolio',
      label: 'Portfolio Repository / Site',
      kind: profile.portfolioUrl.includes('github.com') ? 'github' : 'portfolio',
      url: profile.portfolioUrl,
      cadence: 'weekly',
      defaultVisibility: 'public',
      enabled: true,
      lastCheckedAt: null,
      lastSyncedAt: null,
      lastStatus: null,
      lastNote: 'Saved from your owner profile',
    });
  }
  if (profile.githubUrl) {
    defaults.push({
      id: 'src-github',
      label: 'GitHub Profile',
      kind: 'github',
      url: profile.githubUrl,
      cadence: 'weekly',
      defaultVisibility: 'public',
      enabled: true,
      lastCheckedAt: null,
      lastSyncedAt: null,
      lastStatus: null,
      lastNote: 'Fetches profile & latest public repos',
    });
  }
  if (profile.linkedinUrl) {
    defaults.push({
      id: 'src-linkedin',
      label: 'LinkedIn Profile',
      kind: 'linkedin',
      url: profile.linkedinUrl,
      cadence: 'monthly',
      defaultVisibility: 'public',
      enabled: true,
      lastCheckedAt: null,
      lastSyncedAt: null,
      lastStatus: 'requires_paste',
      lastNote: 'Paste About / Experience text to extract facts',
    });
  }
  return defaults;
}

async function loadSyncSources(ownerId: string, profile: {
  portfolioUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
}): Promise<SyncSource[]> {
  const rows = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.ownerId, ownerId), eq(integrations.providerKey, SYNC_PROVIDER_KEY)))
    .limit(1);

  if (rows.length > 0 && rows[0].configSummary?.['sourcesJson']) {
    try {
      const parsed = JSON.parse(rows[0].configSummary['sourcesJson']) as SyncSource[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through to defaults
    }
  }

  const seeded = buildDefaultSyncSources(profile);
  await saveSyncSources(ownerId, seeded);
  return seeded;
}

async function saveSyncSources(ownerId: string, sources: SyncSource[]): Promise<void> {
  const existing = await db
    .select({ id: integrations.id })
    .from(integrations)
    .where(and(eq(integrations.ownerId, ownerId), eq(integrations.providerKey, SYNC_PROVIDER_KEY)))
    .limit(1);

  const summary: Record<string, string> = {
    sourcesJson: JSON.stringify(sources.slice(0, 20)),
    updatedAt: new Date().toISOString(),
  };

  if (existing.length > 0) {
    await db
      .update(integrations)
      .set({ configSummary: summary, status: 'connected', updatedAt: new Date() })
      .where(eq(integrations.id, existing[0].id));
  } else {
    await db.insert(integrations).values({
      ownerId,
      providerKey: SYNC_PROVIDER_KEY,
      name: 'Knowledge Sync Sources',
      category: 'ai',
      status: 'connected',
      description: 'LinkedIn, portfolio, GitHub, and website sources configured for periodic knowledge base review.',
      configSummary: summary,
    });
  }
}

app.get('/api/private/sync/sources', requireOwner, async (req: AuthRequest, res) => {
  try {
    const sources = await loadSyncSources(req.profile!.id, req.profile!);
    const dueCount = sources.filter((s) => isSourceDueForSync(s)).length;
    res.json({
      sources: sources.map((s) => ({ ...s, isDue: isSourceDueForSync(s) })),
      dueCount,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load sync sources.', err);
  }
});

app.post('/api/private/sync/sources', requireOwner, async (req: AuthRequest, res) => {
  const parsed = syncSourceInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid source details.' });
    return;
  }
  const urlCheck = validatePublicSyncUrl(parsed.data.url);
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.error });
    return;
  }
  try {
    const sources = await loadSyncSources(req.profile!.id, req.profile!);
    const newSource: SyncSource = {
      id: `src-${Date.now()}`,
      label: parsed.data.label,
      kind: parsed.data.kind as SyncSourceKind,
      url: urlCheck.url.toString(),
      cadence: parsed.data.cadence as SyncCadence,
      defaultVisibility: parsed.data.defaultVisibility,
      enabled: parsed.data.enabled,
      lastCheckedAt: null,
      lastSyncedAt: null,
      lastStatus: parsed.data.kind === 'linkedin' ? 'requires_paste' : null,
      lastNote:
        parsed.data.kind === 'linkedin'
          ? 'Paste About / Experience text to extract facts'
          : 'Ready to check',
    };
    const next = [...sources, newSource];
    await saveSyncSources(req.profile!.id, next);
    res.status(201).json({ source: { ...newSource, isDue: isSourceDueForSync(newSource) } });
  } catch (err) {
    sendError(res, 500, 'Failed to add sync source.', err);
  }
});

app.patch('/api/private/sync/sources/:id', requireOwner, async (req: AuthRequest, res) => {
  const parsed = syncSourceInputSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }
  if (parsed.data.url) {
    const urlCheck = validatePublicSyncUrl(parsed.data.url);
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
  }
  try {
    const id = String(req.params['id'] ?? '');
    const sources = await loadSyncSources(req.profile!.id, req.profile!);
    const idx = sources.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Sync source not found.' });
      return;
    }
    const updated: SyncSource = { ...sources[idx], ...parsed.data };
    sources[idx] = updated;
    await saveSyncSources(req.profile!.id, sources);
    res.json({ source: { ...updated, isDue: isSourceDueForSync(updated) } });
  } catch (err) {
    sendError(res, 500, 'Failed to update sync source.', err);
  }
});

app.delete('/api/private/sync/sources/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    const sources = await loadSyncSources(req.profile!.id, req.profile!);
    await saveSyncSources(
      req.profile!.id,
      sources.filter((s) => s.id !== id)
    );
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete sync source.', err);
  }
});

const syncRunSchema = z.object({
  sourceId: z.string().trim().max(100).optional(),
  pastedText: z.string().trim().max(24000).optional(),
  label: z.string().trim().max(80).optional(),
  url: z.string().trim().max(300).optional(),
  defaultVisibility: z.enum(['public', 'private']).default('public'),
});

app.post('/api/private/sync/run', requireOwner, async (req: AuthRequest, res) => {
  const parsed = syncRunSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sync request.' });
    return;
  }

  try {
    const existingEntries = await db
      .select({ title: knowledgeEntries.title })
      .from(knowledgeEntries)
      .where(eq(knowledgeEntries.ownerId, req.profile!.id));
    const existingTitles = existingEntries.map((e) => e.title);

    // Direct pasted text import (LinkedIn About / Experience / Posts / CV / notes)
    if (parsed.data.pastedText && parsed.data.pastedText.length >= 20) {
      const drafts = await extractKnowledgeDraftsWithAI({
        sourceId: parsed.data.sourceId,
        sourceLabel: parsed.data.label?.trim() || 'LinkedIn / Pasted Update',
        sourceUrl: parsed.data.url?.trim() || 'Owner pasted update',
        defaultVisibility: parsed.data.defaultVisibility,
        rawText: parsed.data.pastedText,
        existingTitles,
      });

      if (parsed.data.sourceId) {
        const sources = await loadSyncSources(req.profile!.id, req.profile!);
        const target = sources.find((s) => s.id === parsed.data.sourceId);
        if (target) {
          target.lastCheckedAt = new Date().toISOString();
          target.lastStatus = 'ok';
          target.lastNote = `Extracted ${drafts.length} draft${drafts.length === 1 ? '' : 's'} from pasted text`;
          await saveSyncSources(req.profile!.id, sources);
        }
      }

      res.json({
        drafts,
        results: [
          {
            sourceLabel: parsed.data.label?.trim() || 'Pasted Update',
            ok: true,
            draftCount: drafts.length,
            note: `Extracted ${drafts.length} reviewable knowledge ${drafts.length === 1 ? 'draft' : 'drafts'}.`,
          },
        ],
      });
      return;
    }

    const sources = await loadSyncSources(req.profile!.id, req.profile!);
    const targets = parsed.data.sourceId
      ? sources.filter((s) => s.id === parsed.data.sourceId)
      : sources.filter((s) => s.enabled);

    if (targets.length === 0) {
      res.status(404).json({ error: 'No matching enabled sync sources found.' });
      return;
    }

    const allDrafts = [];
    const results: Array<{
      sourceId: string;
      sourceLabel: string;
      ok: boolean;
      requiresPaste?: boolean;
      draftCount: number;
      note: string;
    }> = [];

    for (const source of targets) {
      const fetched = await fetchSyncSourceContent(source);
      source.lastCheckedAt = new Date().toISOString();
      if (!fetched.ok) {
        source.lastStatus = fetched.requiresPaste ? 'requires_paste' : 'error';
        source.lastNote = fetched.note;
        results.push({
          sourceId: source.id,
          sourceLabel: source.label,
          ok: false,
          requiresPaste: fetched.requiresPaste,
          draftCount: 0,
          note: fetched.note,
        });
        continue;
      }

      const drafts = await extractKnowledgeDraftsWithAI({
        sourceId: source.id,
        sourceLabel: source.label,
        sourceUrl: source.url,
        defaultVisibility: source.defaultVisibility,
        rawText: fetched.text,
        existingTitles,
      });

      source.lastStatus = 'ok';
      source.lastNote = `${fetched.note} Found ${drafts.length} draft${drafts.length === 1 ? '' : 's'}.`;
      allDrafts.push(...drafts);
      results.push({
        sourceId: source.id,
        sourceLabel: source.label,
        ok: true,
        draftCount: drafts.length,
        note: source.lastNote,
      });
    }

    await saveSyncSources(req.profile!.id, sources);
    res.json({ drafts: allDrafts, results });
  } catch (err) {
    sendError(res, 500, 'Failed to run knowledge sync.', err);
  }
});

const syncCommitSchema = z.object({
  drafts: z
    .array(
      z.object({
        sourceId: z.string().trim().max(100).optional(),
        category: z.enum(KNOWLEDGE_CATEGORIES),
        title: z.string().trim().min(2).max(160),
        content: z.string().trim().min(5).max(8000),
        visibility: z.enum(['public', 'private']).default('public'),
        source: z.string().trim().max(200).default('Periodic source sync'),
        tags: z.array(z.string().trim().max(40)).max(12).optional(),
      })
    )
    .min(1)
    .max(15),
});

app.post('/api/private/sync/commit', requireOwner, async (req: AuthRequest, res) => {
  const parsed = syncCommitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid drafts payload.' });
    return;
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const createdEntries = [];
    const touchedSourceIds = new Set<string>();

    for (const draft of parsed.data.drafts) {
      const embedding = await getAIProvider().embedText(`${draft.title}\n${draft.content}`);
      const [created] = await db
        .insert(knowledgeEntries)
        .values({
          ownerId: req.profile!.id,
          category: draft.category,
          title: draft.title,
          content: draft.content,
          summary: draft.content.slice(0, 140),
          visibility: draft.visibility,
          source: draft.source,
          verified: true,
          isOutdated: false,
          recordedDate: today,
          tags: draft.tags ?? ['source-sync'],
          embedding: embedding ?? undefined,
        })
        .returning();

      if (draft.sourceId) touchedSourceIds.add(draft.sourceId);
      createdEntries.push({ ...created, hasEmbedding: Boolean(embedding), embedding: undefined });
    }

    if (touchedSourceIds.size > 0) {
      const sources = await loadSyncSources(req.profile!.id, req.profile!);
      const nowIso = new Date().toISOString();
      for (const s of sources) {
        if (touchedSourceIds.has(s.id)) {
          s.lastSyncedAt = nowIso;
          s.lastStatus = 'ok';
          s.lastNote = `Synced ${today}`;
        }
      }
      await saveSyncSources(req.profile!.id, sources);
    }

    await logAuditEvent({
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      actorRole: 'owner',
      environment: 'private',
      action: 'knowledge_synced',
      resourceType: 'knowledge_entries',
      resourceId: `${createdEntries.length}`,
      outcome: 'success',
      details: { count: createdEntries.length, sources: Array.from(touchedSourceIds) },
    });

    res.status(201).json({ createdCount: createdEntries.length, entries: createdEntries });
  } catch (err) {
    sendError(res, 500, 'Failed to save synced entries.', err);
  }
});

// Documents Upload + Chunking + pgvector Embedding
const documentUploadSchema = z.object({
  title: z.string().trim().min(2).max(160),
  filename: z.string().trim().min(1).max(160),
  content: z.string().trim().min(20).max(50000),
  mimeType: z.string().trim().max(80).default('text/plain'),
  visibility: z.enum(['public', 'private']).default('private'),
});

app.get('/api/private/documents', requireOwner, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: documents.id,
        title: documents.title,
        filename: documents.filename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        storageProvider: documents.storageProvider,
        storageKey: documents.storageKey,
        visibility: documents.visibility,
        status: documents.status,
        chunkCount: documents.chunkCount,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(eq(documents.ownerId, req.profile!.id))
      .orderBy(desc(documents.createdAt));
    res.json({ documents: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load documents.', err);
  }
});

app.post('/api/private/documents', requireOwner, async (req: AuthRequest, res) => {
  const parsed = documentUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid document payload' });
    return;
  }

  try {
    const adapter = getStorageAdapter();
    const stored = await adapter.storeTextDocument(
      parsed.data.filename,
      parsed.data.content,
      parsed.data.visibility
    );
    const chunks = chunkText(parsed.data.content);

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: req.profile!.id,
        title: parsed.data.title,
        filename: parsed.data.filename,
        mimeType: parsed.data.mimeType,
        sizeBytes: Buffer.byteLength(parsed.data.content, 'utf-8'),
        storageProvider: stored.provider,
        storageKey: stored.storageKey,
        visibility: parsed.data.visibility,
        status: 'processing',
        rawContent: parsed.data.content,
        chunkCount: chunks.length,
      })
      .returning();

    const ai = getAIProvider();
    for (const chunk of chunks) {
      const emb = await ai.embedText(chunk.content);
      await db.insert(documentChunks).values({
        documentId: doc.id,
        ownerId: req.profile!.id,
        chunkIndex: chunk.index,
        content: chunk.content,
        tokenEstimate: chunk.tokenEstimate,
        visibility: parsed.data.visibility,
        embedding: emb ?? undefined,
        metadata: { title: doc.title, filename: doc.filename },
      });
    }

    const [updatedDoc] = await db
      .update(documents)
      .set({ status: 'indexed', chunkCount: chunks.length, updatedAt: new Date() })
      .where(eq(documents.id, doc.id))
      .returning();

    await logAuditEvent({
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      actorRole: 'owner',
      environment: 'private',
      action: 'document_indexed',
      resourceType: 'documents',
      resourceId: doc.id,
      outcome: 'success',
      details: { chunks: chunks.length, provider: stored.provider, visibility: doc.visibility },
    });

    res.status(201).json({ document: updatedDoc });
  } catch (err) {
    sendError(res, 500, 'Failed to process and index document.', err);
  }
});

app.delete('/api/private/documents/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    await db.delete(documents).where(and(eq(documents.id, id), eq(documents.ownerId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete document.', err);
  }
});

// Three-Layer Memories CRUD
const memorySchema = z.object({
  layer: z.enum(['permanent', 'working', 'episodic']),
  visibility: z.enum(['public', 'private']).default('private'),
  content: z.string().trim().min(5).max(4000),
  source: z.string().trim().max(160).default('Owner entry'),
  confidence: z.number().int().min(0).max(100).default(100),
  isConflict: z.boolean().default(false),
  conflictNote: z.string().trim().max(400).optional(),
});

app.get('/api/private/memories', requireOwner, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: memories.id,
        layer: memories.layer,
        visibility: memories.visibility,
        content: memories.content,
        source: memories.source,
        confidence: memories.confidence,
        isConflict: memories.isConflict,
        conflictNote: memories.conflictNote,
        createdAt: memories.createdAt,
        updatedAt: memories.updatedAt,
      })
      .from(memories)
      .where(and(eq(memories.ownerId, req.profile!.id), isNull(memories.supersededById)))
      .orderBy(desc(memories.updatedAt));
    res.json({ memories: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load memories.', err);
  }
});

app.post('/api/private/memories', requireOwner, async (req: AuthRequest, res) => {
  const parsed = memorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid memory' });
    return;
  }

  try {
    const embedding = await getAIProvider().embedText(parsed.data.content);
    const [created] = await db
      .insert(memories)
      .values({
        ownerId: req.profile!.id,
        layer: parsed.data.layer,
        visibility: parsed.data.visibility,
        content: parsed.data.content,
        source: parsed.data.source,
        confidence: parsed.data.confidence,
        isConflict: parsed.data.isConflict,
        conflictNote: parsed.data.conflictNote ?? '',
        embedding: embedding ?? undefined,
      })
      .returning();

    res.status(201).json({ memory: { ...created, embedding: undefined } });
  } catch (err) {
    sendError(res, 500, 'Failed to save memory.', err);
  }
});

app.patch('/api/private/memories/:id', requireOwner, async (req: AuthRequest, res) => {
  const parsed = memorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid memory update' });
    return;
  }

  try {
    const id = String(req.params['id'] ?? '');
    const updates: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.content) {
      const emb = await getAIProvider().embedText(parsed.data.content);
      if (emb) updates['embedding'] = emb;
    }
    const [updated] = await db
      .update(memories)
      .set(updates)
      .where(and(eq(memories.id, id), eq(memories.ownerId, req.profile!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ memory: { ...updated, embedding: undefined } });
  } catch (err) {
    sendError(res, 500, 'Failed to update memory.', err);
  }
});

app.delete('/api/private/memories/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    await db.delete(memories).where(and(eq(memories.id, id), eq(memories.ownerId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete memory.', err);
  }
});

// Projects CRUD
const projectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10).max(4000),
  category: z.string().trim().max(80).default('Product Engineering'),
  status: z.enum(['completed', 'ongoing', 'concept']).default('ongoing'),
  visibility: z.enum(['public', 'private']).default('public'),
  role: z.string().trim().max(100).default('Founder & Engineer'),
  timeline: z.string().trim().max(80).default('Active'),
  techStack: z.array(z.string().trim().max(40)).max(15).default([]),
  highlights: z.array(z.string().trim().max(120)).max(10).default([]),
  url: z.string().trim().max(300).optional(),
  repoUrl: z.string().trim().max(300).optional(),
});

app.get('/api/private/projects', requireOwner, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, req.profile!.id))
      .orderBy(asc(projects.sortOrder), desc(projects.updatedAt));
    res.json({ projects: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load projects.', err);
  }
});

app.post('/api/private/projects', requireOwner, async (req: AuthRequest, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid project payload' });
    return;
  }

  try {
    const slug =
      parsed.data.slug ||
      `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const [created] = await db
      .insert(projects)
      .values({
        ownerId: req.profile!.id,
        slug,
        name: parsed.data.name,
        tagline: parsed.data.tagline,
        description: parsed.data.description,
        category: parsed.data.category,
        status: parsed.data.status,
        visibility: parsed.data.visibility,
        role: parsed.data.role,
        timeline: parsed.data.timeline,
        techStack: parsed.data.techStack,
        highlights: parsed.data.highlights,
        url: parsed.data.url ?? '',
        repoUrl: parsed.data.repoUrl ?? '',
      })
      .returning();
    res.status(201).json({ project: created });
  } catch (err) {
    sendError(res, 500, 'Failed to create project.', err);
  }
});

app.patch('/api/private/projects/:id', requireOwner, async (req: AuthRequest, res) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid project update' });
    return;
  }
  try {
    const id = String(req.params['id'] ?? '');
    const [updated] = await db
      .update(projects)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.ownerId, req.profile!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ project: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update project.', err);
  }
});

app.delete('/api/private/projects/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    await db.delete(projects).where(and(eq(projects.id, id), eq(projects.ownerId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete project.', err);
  }
});

// Tasks CRUD (Strictly Private)
const taskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1500).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  status: z.enum(['todo', 'in_progress', 'done']).default('todo'),
  dueDate: z.string().trim().max(20).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
});

app.get('/api/private/tasks', requireOwner, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, req.profile!.id))
      .orderBy(desc(tasks.updatedAt));
    res.json({ tasks: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load tasks.', err);
  }
});

app.post('/api/private/tasks', requireOwner, async (req: AuthRequest, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task payload' });
    return;
  }
  try {
    const [created] = await db
      .insert(tasks)
      .values({
        ownerId: req.profile!.id,
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        priority: parsed.data.priority,
        status: parsed.data.status,
        dueDate: parsed.data.dueDate ?? null,
        projectId: parsed.data.projectId ?? null,
        source: 'manual',
      })
      .returning();
    res.status(201).json({ task: created });
  } catch (err) {
    sendError(res, 500, 'Failed to create task.', err);
  }
});

app.patch('/api/private/tasks/:id', requireOwner, async (req: AuthRequest, res) => {
  const parsed = taskSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task update' });
    return;
  }
  try {
    const id = String(req.params['id'] ?? '');
    const [updated] = await db
      .update(tasks)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, req.profile!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update task.', err);
  }
});

app.delete('/api/private/tasks/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] ?? '');
    await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerId, req.profile!.id)));
    res.json({ deleted: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete task.', err);
  }
});

// Approval Center & Audit Logs
app.get('/api/private/actions', requireOwner, async (req: AuthRequest, res) => {
  try {
    const [requests, logs, perms] = await Promise.all([
      db.select().from(actionRequests).where(eq(actionRequests.ownerId, req.profile!.id)).orderBy(desc(actionRequests.createdAt)).limit(50),
      db.select().from(actionLogs).orderBy(desc(actionLogs.createdAt)).limit(80),
      db.select().from(permissions).where(eq(permissions.ownerId, req.profile!.id)),
    ]);
    res.json({ actionRequests: requests, actionLogs: logs, permissions: perms });
  } catch (err) {
    sendError(res, 500, 'Failed to load approval queue.', err);
  }
});

const createActionSchema = z.object({
  actionType: z.enum(['create_task', 'save_memory', 'draft_email', 'schedule_event', 'update_project', 'send_whatsapp_followup']),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(5).max(1000),
  payload: z.record(z.string(), z.unknown()).default({}),
});

app.post('/api/private/actions', requireOwner, async (req: AuthRequest, res) => {
  const parsed = createActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid action request' });
    return;
  }
  try {
    const created = await createActionRequest({
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      actionType: parsed.data.actionType,
      title: parsed.data.title,
      summary: parsed.data.summary,
      payload: parsed.data.payload,
    });
    res.status(201).json({ actionRequest: created });
  } catch (err) {
    sendError(res, 500, 'Failed to propose action.', err);
  }
});

const decideActionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  decisionNote: z.string().trim().max(400).optional(),
});

app.post('/api/private/actions/:id/decide', requireOwner, async (req: AuthRequest, res) => {
  const parsed = decideActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision' });
    return;
  }
  try {
    const id = String(req.params['id'] ?? '');
    const updated = await decideActionRequest({
      requestId: id,
      ownerId: req.profile!.id,
      actorEmail: req.user!.email ?? 'owner',
      decision: parsed.data.decision,
      decisionNote: parsed.data.decisionNote,
    });
    res.json({ actionRequest: updated });
  } catch (err) {
    sendError(res, 400, err instanceof Error ? err.message : 'Unable to process action decision.', err);
  }
});

// Profile, Personality & Settings
const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  displayName: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(180).optional(),
  bio: z.string().trim().max(2000).optional(),
  location: z.string().trim().max(100).optional(),
  education: z.string().trim().max(200).optional(),
  portfolioUrl: z.string().trim().max(300).optional(),
  githubUrl: z.string().trim().max(300).optional(),
  linkedinUrl: z.string().trim().max(300).optional(),
  personalityConfig: z
    .object({
      tone: z.string().trim().max(240),
      traits: z.array(z.string().trim().max(120)).max(15),
      rules: z.array(z.string().trim().max(240)).max(15),
      publicDisclosure: z.string().trim().max(320),
    })
    .optional(),
});

app.patch('/api/private/profile', requireOwner, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
    return;
  }
  try {
    const [updated] = await db
      .update(profiles)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(profiles.id, req.profile!.id))
      .returning();
    res.json({ profile: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update profile.', err);
  }
});

const preferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  defaultModel: z.enum(['gemini-helium', 'gemini-3.5-flash-lite']).optional(),
  thinkingLevel: z.enum(['minimal', 'low', 'medium', 'high']).optional(),
  communicationTone: z.string().trim().max(80).optional(),
  publicGreeting: z.string().trim().max(600).optional(),
  privateGreeting: z.string().trim().max(600).optional(),
  authorizedWhatsappNumbers: z.array(z.string().trim().max(40)).max(10).optional(),
  requireApprovalForWrites: z.boolean().optional(),
});

app.get('/api/private/settings', requireOwner, async (req: AuthRequest, res) => {
  try {
    const [prefsRows, integrationRows, contactsRows] = await Promise.all([
      db.select().from(userPreferences).where(eq(userPreferences.ownerId, req.profile!.id)).limit(1),
      db.select().from(integrations).where(eq(integrations.ownerId, req.profile!.id)),
      db.select().from(contacts).orderBy(desc(contacts.createdAt)).limit(50),
    ]);
    res.json({
      profile: req.profile,
      preferences: prefsRows[0] ?? null,
      integrations: integrationRows.map((i) => ({
        ...i,
        status:
          i.providerKey === 'gemini_ai'
            ? getAIProvider().isConfigured()
              ? 'connected'
              : 'requires_env'
            : i.providerKey === 'twilio_whatsapp'
              ? getTwilioConfigStatus().configured
                ? 'connected'
                : 'requires_env'
              : i.providerKey === 'gcs_storage'
                ? process.env['GCS_BUCKET_NAME']
                  ? 'connected'
                  : 'planned'
                : i.status,
      })),
      contacts: contactsRows,
      runtime: {
        geminiConfigured: getAIProvider().isConfigured(),
        twilio: getTwilioConfigStatus(),
        gcsConfigured: Boolean(process.env['GCS_BUCKET_NAME']),
        webhookEndpoint: '/api/webhooks/twilio/whatsapp',
      },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load settings.', err);
  }
});

app.patch('/api/private/settings', requireOwner, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings update' });
    return;
  }
  try {
    const [updated] = await db
      .update(userPreferences)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(userPreferences.ownerId, req.profile!.id))
      .returning();
    res.json({ preferences: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update settings.', err);
  }
});

app.patch('/api/private/contacts/:id', requireOwner, async (req, res) => {
  const statusSchema = z.object({
    status: z.enum(['new', 'reviewed', 'replied', 'archived']),
  });
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  try {
    const id = String(req.params['id'] ?? '');
    const [updated] = await db
      .update(contacts)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(contacts.id, id))
      .returning();
    res.json({ contact: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update inquiry status.', err);
  }
});

// Portable Owner Twin Backup (JSON, excludes raw embedding vectors and server credentials)
app.get('/api/private/export', requireOwner, async (req: AuthRequest, res) => {
  try {
    const ownerId = req.profile!.id;
    const [prefsRows, kbRows, memRows, projRows, taskRows, syncSources] = await Promise.all([
      db
        .select({
          defaultModel: userPreferences.defaultModel,
          thinkingLevel: userPreferences.thinkingLevel,
          communicationTone: userPreferences.communicationTone,
          publicGreeting: userPreferences.publicGreeting,
          privateGreeting: userPreferences.privateGreeting,
          requireApprovalForWrites: userPreferences.requireApprovalForWrites,
        })
        .from(userPreferences)
        .where(eq(userPreferences.ownerId, ownerId))
        .limit(1),
      db
        .select({
          category: knowledgeEntries.category,
          title: knowledgeEntries.title,
          content: knowledgeEntries.content,
          summary: knowledgeEntries.summary,
          visibility: knowledgeEntries.visibility,
          source: knowledgeEntries.source,
          verified: knowledgeEntries.verified,
          isOutdated: knowledgeEntries.isOutdated,
          recordedDate: knowledgeEntries.recordedDate,
          tags: knowledgeEntries.tags,
          updatedAt: knowledgeEntries.updatedAt,
        })
        .from(knowledgeEntries)
        .where(eq(knowledgeEntries.ownerId, ownerId))
        .orderBy(asc(knowledgeEntries.category), desc(knowledgeEntries.updatedAt)),
      db
        .select({
          layer: memories.layer,
          visibility: memories.visibility,
          content: memories.content,
          source: memories.source,
          confidence: memories.confidence,
          isConflict: memories.isConflict,
          conflictNote: memories.conflictNote,
          updatedAt: memories.updatedAt,
        })
        .from(memories)
        .where(and(eq(memories.ownerId, ownerId), isNull(memories.supersededById)))
        .orderBy(desc(memories.updatedAt)),
      db
        .select({
          name: projects.name,
          tagline: projects.tagline,
          description: projects.description,
          category: projects.category,
          status: projects.status,
          visibility: projects.visibility,
          role: projects.role,
          timeline: projects.timeline,
          techStack: projects.techStack,
        })
        .from(projects)
        .where(eq(projects.ownerId, ownerId))
        .orderBy(asc(projects.sortOrder), desc(projects.updatedAt)),
      db
        .select({
          title: tasks.title,
          description: tasks.description,
          priority: tasks.priority,
          status: tasks.status,
          dueDate: tasks.dueDate,
        })
        .from(tasks)
        .where(eq(tasks.ownerId, ownerId))
        .orderBy(desc(tasks.updatedAt)),
      loadSyncSources(ownerId, req.profile!),
    ]);

    const p = req.profile!;
    const snapshot = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: {
        fullName: p.fullName,
        displayName: p.displayName,
        headline: p.headline,
        bio: p.bio,
        location: p.location,
        education: p.education,
        portfolioUrl: p.portfolioUrl,
        githubUrl: p.githubUrl,
        linkedinUrl: p.linkedinUrl,
        personalityConfig: p.personalityConfig,
      },
      preferences: prefsRows[0] ?? null,
      knowledgeEntries: kbRows,
      memories: memRows,
      projects: projRows,
      tasks: taskRows,
      syncSources: syncSources.map(({ id: _id, ...rest }) => rest),
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.json(snapshot);
  } catch (err) {
    sendError(res, 500, 'Failed to export twin backup.', err);
  }
});

// Unknown API route handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Global error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// Mount Vite middleware in dev, API-only JSON root on Cloud Run, or static dist in unified prod
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';
  const isApiOnly = process.env['API_ONLY'] === 'true';

  if (isApiOnly) {
    app.get('/', (_req, res) => {
      res.json({
        ok: true,
        service: 'davidokereke-ai-api',
        health: '/api/health',
      });
    });
  } else if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(
      `DavidOkereke AI server (${isApiOnly ? 'api-only' : isProd ? 'production' : 'development'}) listening on http://0.0.0.0:${port}`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Closing HTTP server and database pool...`);
    server.close(async () => {
      try {
        await closePool();
      } catch (err) {
        console.error('Error closing database pool:', err);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
