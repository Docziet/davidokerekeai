import crypto from 'crypto';

/**
 * Normalizes a WhatsApp sender/recipient phone number to a comparable E.164 form
 * (strips `whatsapp:` prefix, spaces, dashes, parentheses).
 */
export function normalizeWhatsAppNumber(input: string): string {
  return input
    .trim()
    .replace(/^whatsapp:/i, '')
    .replace(/[\s\-()]/g, '')
    .toLowerCase();
}

/**
 * Checks whether an incoming WhatsApp sender is authorized for Private Digital Twin mode.
 */
export function isAuthorizedPrivateSender(
  sender: string,
  authorizedNumbers: string[]
): boolean {
  const normalizedSender = normalizeWhatsAppNumber(sender);
  if (!normalizedSender) return false;
  return authorizedNumbers.some(
    (num) => normalizeWhatsAppNumber(num) === normalizedSender && normalizedSender.length >= 7
  );
}

/**
 * Computes Twilio's X-Twilio-Signature HMAC-SHA1 digest for webhook verification.
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function computeTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>
): string {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + (params[key] ?? '');
  }
  return crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
}

/**
 * Timing-safe verification of Twilio webhook request signature.
 */
export function verifyTwilioSignature(
  authToken: string,
  signatureHeader: string | undefined,
  url: string,
  params: Record<string, string>
): boolean {
  if (!authToken || !signatureHeader) return false;
  const expected = computeTwilioSignature(authToken, url, params);
  const a = Buffer.from(signatureHeader, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Escapes XML special characters for safe TwiML responses.
 */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
