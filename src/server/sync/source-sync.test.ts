import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectSyncIntent,
  extractGitHubRepo,
  extractGitHubUsername,
  isPrivateOrLocalIp,
  isSourceDueForSync,
  stripHtmlToText,
  validatePublicSyncUrl,
} from './source-sync';

test('isPrivateOrLocalIp blocks loopback, RFC1918, metadata, and IPv6 local addresses', () => {
  assert.equal(isPrivateOrLocalIp('127.0.0.1'), true);
  assert.equal(isPrivateOrLocalIp('10.0.0.1'), true);
  assert.equal(isPrivateOrLocalIp('172.16.5.10'), true);
  assert.equal(isPrivateOrLocalIp('192.168.1.44'), true);
  assert.equal(isPrivateOrLocalIp('169.254.169.254'), true);
  assert.equal(isPrivateOrLocalIp('::1'), true);
  assert.equal(isPrivateOrLocalIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrLocalIp('fe80::1'), true);
  assert.equal(isPrivateOrLocalIp('8.8.8.8'), false);
  assert.equal(isPrivateOrLocalIp('140.82.121.4'), false);
});

test('validatePublicSyncUrl allows public HTTPS and rejects unsafe schemes or local hosts', () => {
  assert.equal(validatePublicSyncUrl('https://github.com/Docziet').ok, true);
  assert.equal(validatePublicSyncUrl('http://localhost:3000/api').ok, false);
  assert.equal(validatePublicSyncUrl('http://127.0.0.1/secret').ok, false);
  assert.equal(validatePublicSyncUrl('http://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validatePublicSyncUrl('file:///etc/passwd').ok, false);
  assert.equal(validatePublicSyncUrl('https://user:pass@example.com').ok, false);
});

test('stripHtmlToText removes scripts, styles, and tags cleanly', () => {
  const html = '<html><head><style>.x{color:red}</style></head><body><script>alert(1)</script><h1>David Okereke</h1><p>CEO &amp; Developer</p></body></html>';
  const text = stripHtmlToText(html);
  assert.equal(text.includes('alert(1)'), false);
  assert.equal(text.includes('.x{color:red}'), false);
  assert.equal(text.includes('David Okereke'), true);
  assert.equal(text.includes('CEO & Developer'), true);
});

test('extractGitHubRepo and extractGitHubUsername parse GitHub URLs accurately', () => {
  assert.deepEqual(extractGitHubRepo('https://github.com/Docziet/david-okereke-portfolio'), {
    owner: 'Docziet',
    repo: 'david-okereke-portfolio',
  });
  assert.equal(extractGitHubUsername('https://github.com/Docziet'), 'Docziet');
  assert.equal(extractGitHubUsername('https://example.com/Docziet'), null);
});

test('isSourceDueForSync respects manual, weekly, and monthly cadences', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  const base = {
    id: '1',
    label: 'Portfolio',
    kind: 'portfolio' as const,
    url: 'https://example.com',
    defaultVisibility: 'public' as const,
    enabled: true,
  };
  assert.equal(isSourceDueForSync({ ...base, cadence: 'manual', lastSyncedAt: null }, now), false);
  assert.equal(isSourceDueForSync({ ...base, cadence: 'weekly', lastSyncedAt: null }, now), true);
  assert.equal(
    isSourceDueForSync({ ...base, cadence: 'weekly', lastSyncedAt: '2026-12-24T12:00:00Z' }, now),
    false
  );
  assert.equal(
    isSourceDueForSync({ ...base, cadence: 'weekly', lastSyncedAt: '2026-12-10T12:00:00Z' }, now),
    true
  );
  assert.equal(
    isSourceDueForSync({ ...base, cadence: 'monthly', lastSyncedAt: '2026-11-15T12:00:00Z' }, now),
    true
  );
});

test('detectSyncIntent catches natural requests to refresh the knowledge base', () => {
  assert.equal(detectSyncIntent('Please update my knowledge base from my LinkedIn'), true);
  assert.equal(detectSyncIntent('Sync my portfolio and GitHub projects'), true);
  assert.equal(detectSyncIntent('What tasks are due tomorrow?'), false);
});
