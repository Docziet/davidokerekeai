import assert from 'node:assert/strict';
import test from 'node:test';
import { isOriginAllowed, parseAllowedOrigins } from './cors.ts';

test('parseAllowedOrigins normalizes origins and rejects wildcards and unsafe schemes', () => {
  const list = parseAllowedOrigins(
    ' https://ai.davidokereke.com.ng/ , *, javascript:alert(1), https://preview.vercel.app/path ',
    ['https://app.example.com/']
  );
  assert.deepEqual(list, [
    'https://app.example.com',
    'https://ai.davidokereke.com.ng',
    'https://preview.vercel.app',
  ]);
});

test('isOriginAllowed enforces exact origin allowlist and respects allowLocalDev', () => {
  const allowlist = ['https://ai.davidokereke.com.ng'];
  assert.equal(isOriginAllowed('https://ai.davidokereke.com.ng', allowlist, false), true);
  assert.equal(isOriginAllowed('https://evil.example', allowlist, false), false);
  assert.equal(isOriginAllowed('https://ai.davidokereke.com.ng.evil.com', allowlist, false), false);
  assert.equal(isOriginAllowed(undefined, allowlist, false), false);
  assert.equal(isOriginAllowed('http://localhost:5173', allowlist, false), false);
  assert.equal(isOriginAllowed('http://localhost:5173', allowlist, true), true);
  assert.equal(isOriginAllowed('http://127.0.0.1:3000', allowlist, true), true);
});
