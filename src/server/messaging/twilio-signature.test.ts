import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTwilioSignature,
  escapeXml,
  isAuthorizedPrivateSender,
  normalizeWhatsAppNumber,
  verifyTwilioSignature,
} from './twilio-signature';

test('normalizeWhatsAppNumber strips whatsapp prefix and formatting', () => {
  assert.equal(normalizeWhatsAppNumber('whatsapp:+234 801-234 (5678)'), '+2348012345678');
});

test('isAuthorizedPrivateSender matches only explicitly authorized numbers', () => {
  const allowed = ['+2348012345678'];
  assert.equal(isAuthorizedPrivateSender('whatsapp:+234 801 234 5678', allowed), true);
  assert.equal(isAuthorizedPrivateSender('whatsapp:+2348099999999', allowed), false);
  assert.equal(isAuthorizedPrivateSender('', allowed), false);
});

test('verifyTwilioSignature accepts valid HMAC-SHA1 and rejects tampered payloads', () => {
  const token = 'test-auth-token-12345';
  const url = 'https://example.com/api/webhooks/twilio/whatsapp';
  const params = { From: 'whatsapp:+2348012345678', Body: 'Hello twin' };
  const sig = computeTwilioSignature(token, url, params);

  assert.equal(verifyTwilioSignature(token, sig, url, params), true);
  assert.equal(verifyTwilioSignature(token, sig, url, { ...params, Body: 'Tampered' }), false);
  assert.equal(verifyTwilioSignature(token, undefined, url, params), false);
});

test('escapeXml safely encodes TwiML output characters', () => {
  assert.equal(escapeXml('<script>&"test\'</script>'), '&lt;script&gt;&amp;&quot;test&apos;&lt;/script&gt;');
});
