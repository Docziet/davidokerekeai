import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { conversations, userPreferences } from '../../db/schema.ts';
import { getPrimaryOwnerProfile, runTwinChat } from '../ai/engine.ts';
import { logAuditEvent } from '../actions/engine.ts';
import {
  escapeXml,
  isAuthorizedPrivateSender,
  normalizeWhatsAppNumber,
} from './twilio-signature.ts';

export function getTwilioConfigStatus() {
  const hasSid = Boolean(process.env['TWILIO_ACCOUNT_SID']);
  const hasToken = Boolean(process.env['TWILIO_AUTH_TOKEN']);
  const hasPublicNum = Boolean(process.env['TWILIO_WHATSAPP_PUBLIC_NUMBER']);
  const hasPrivateNum = Boolean(process.env['TWILIO_WHATSAPP_PRIVATE_NUMBER']);
  return {
    configured: hasSid && hasToken,
    hasSid,
    hasToken,
    hasPublicNum,
    hasPrivateNum,
  };
}

export async function handleInboundWhatsAppMessage(params: {
  from: string;
  to?: string;
  body: string;
  profileName?: string;
  messageSid?: string;
}): Promise<{ twiml: string; environment: 'private' | 'public'; reply: string }> {
  const owner = await getPrimaryOwnerProfile();
  const prefs = owner
    ? (await db.select().from(userPreferences).where(eq(userPreferences.ownerId, owner.id)).limit(1))[0]
    : undefined;

  const envAuthorized = (process.env['AUTHORIZED_WHATSAPP_PRIVATE_NUMBERS'] ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);

  const authorizedNumbers = Array.from(
    new Set([...(prefs?.authorizedWhatsappNumbers ?? []), ...envAuthorized])
  );

  // Only allow private mode if BOTH the sender is explicitly authorized AND (if configured) targeted to the private number
  const privateNumber = process.env['TWILIO_WHATSAPP_PRIVATE_NUMBER'];
  const targetedPrivate = privateNumber
    ? normalizeWhatsAppNumber(params.to ?? '') === normalizeWhatsAppNumber(privateNumber)
    : true;

  const isPrivateAuthorized =
    targetedPrivate && isAuthorizedPrivateSender(params.from, authorizedNumbers);

  const environment: 'private' | 'public' = isPrivateAuthorized ? 'private' : 'public';
  const normalizedSender = normalizeWhatsAppNumber(params.from);

  // Resume existing WhatsApp thread for this sender within the same strict environment
  const existingConv = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.channel, 'whatsapp'),
        eq(conversations.environment, environment),
        eq(conversations.externalSenderId, normalizedSender)
      )
    )
    .orderBy(desc(conversations.updatedAt))
    .limit(1);

  const result = await runTwinChat({
    environment,
    channel: 'whatsapp',
    userMessage: params.body,
    conversationId: existingConv[0]?.id,
    ownerId: environment === 'private' ? owner?.id : undefined,
    externalSenderId: normalizedSender,
    visitorName: params.profileName || normalizedSender,
  });

  await logAuditEvent({
    ownerId: environment === 'private' ? owner?.id ?? null : null,
    actorEmail: normalizedSender,
    actorRole: environment === 'private' ? 'owner' : 'visitor',
    environment: environment === 'private' ? 'whatsapp_private' : 'whatsapp_public',
    action: 'whatsapp_inbound_processed',
    resourceType: 'conversations',
    resourceId: result.conversationId,
    outcome: 'success',
    details: { messageSid: params.messageSid ?? '' },
  });

  // Safe TwiML response with XML escaping
  const safeReply = escapeXml(result.reply.slice(0, 1550));
  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${safeReply}</Message></Response>`;

  return { twiml, environment, reply: result.reply };
}
