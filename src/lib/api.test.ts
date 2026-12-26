import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApiUrl, normalizeApiBaseUrl } from './api.ts';

test('normalizeApiBaseUrl trims whitespace, removes trailing slashes, and rejects unsafe schemes', () => {
  assert.equal(normalizeApiBaseUrl(undefined), '');
  assert.equal(normalizeApiBaseUrl('   '), '');
  assert.equal(
    normalizeApiBaseUrl('  https://api.davidokereke.com.ng///  '),
    'https://api.davidokereke.com.ng'
  );
  assert.equal(normalizeApiBaseUrl('http://localhost:8080/'), 'http://localhost:8080');
  assert.equal(normalizeApiBaseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeApiBaseUrl('data:text/html,hi'), '');
  assert.equal(normalizeApiBaseUrl('not-a-url'), '');
});

test('buildApiUrl handles relative, unconfigured, configured, and absolute URLs', () => {
  assert.equal(buildApiUrl('/api/public/profile', ''), '/api/public/profile');
  assert.equal(buildApiUrl('api/health', ''), '/api/health');
  assert.equal(
    buildApiUrl('/api/public/profile', 'https://api.davidokereke.com.ng/'),
    'https://api.davidokereke.com.ng/api/public/profile'
  );
  assert.equal(
    buildApiUrl('api/auth/me', 'https://api.davidokereke.com.ng'),
    'https://api.davidokereke.com.ng/api/auth/me'
  );
  assert.equal(
    buildApiUrl('https://other.example/api/x', 'https://api.davidokereke.com.ng'),
    'https://other.example/api/x'
  );
});
