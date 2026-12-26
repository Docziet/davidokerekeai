import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTwinReadinessScore,
  formatTranscriptAsMarkdown,
  getNextTaskStatus,
  slugifyFilename,
  stripMarkdownForSpeech,
} from './twin-helpers';

test('stripMarkdownForSpeech removes markdown formatting while preserving readable words', () => {
  const input = '## Hello **David**\n- Visit [UTME Assist](https://example.com)\nUse `TypeScript` and ```ts\nconst x = 1;\n```';
  const cleaned = stripMarkdownForSpeech(input);
  assert.ok(!cleaned.includes('##'));
  assert.ok(!cleaned.includes('**'));
  assert.ok(!cleaned.includes('https://example.com'));
  assert.ok(cleaned.includes('Hello David'));
  assert.ok(cleaned.includes('Visit UTME Assist'));
  assert.ok(cleaned.includes('TypeScript'));
});

test('formatTranscriptAsMarkdown formats speaker labels and handles empty transcripts', () => {
  const empty = formatTranscriptAsMarkdown('Session', [], { exportedAt: new Date('2026-01-01T12:00:00Z') });
  assert.ok(empty.includes('# Session'));
  assert.ok(empty.includes('_No messages recorded._'));

  const output = formatTranscriptAsMarkdown(
    'Chat with Twin',
    [
      { role: 'user', text: 'Who is David?' },
      { role: 'assistant', text: 'David Okereke Chidozie is a technologist.' },
    ],
    { subtitle: 'Public Preview', exportedAt: new Date('2026-01-01T12:00:00Z') }
  );
  assert.ok(output.includes('> Public Preview'));
  assert.ok(output.includes('### You'));
  assert.ok(output.includes("### David's Digital Twin"));
  assert.ok(output.includes('David Okereke Chidozie is a technologist.'));
});

test('slugifyFilename produces safe lowercase filenames with fallback', () => {
  assert.equal(slugifyFilename("David's UTME Assist — Notes!"), 'davids-utme-assist-notes');
  assert.equal(slugifyFilename('!!!', 'fallback-name'), 'fallback-name');
});

test('getNextTaskStatus cycles through todo -> in_progress -> done -> todo', () => {
  assert.equal(getNextTaskStatus('todo'), 'in_progress');
  assert.equal(getNextTaskStatus('in_progress'), 'done');
  assert.equal(getNextTaskStatus('done'), 'todo');
  assert.equal(getNextTaskStatus('unknown'), 'todo');
});

test('computeTwinReadinessScore calculates bounded score and actionable tips', () => {
  const starter = computeTwinReadinessScore({
    knowledgeCount: 0,
    publicKnowledgeCount: 0,
    memoryCount: 0,
    rulesCount: 0,
    projectCount: 0,
    hasBio: false,
    syncSourcesCount: 0,
  });
  assert.equal(starter.score, 0);
  assert.equal(starter.label, 'Getting Started');
  assert.ok(starter.nextTip.toLowerCase().includes('public knowledge'));

  const complete = computeTwinReadinessScore({
    knowledgeCount: 20,
    publicKnowledgeCount: 8,
    memoryCount: 12,
    rulesCount: 6,
    projectCount: 6,
    hasBio: true,
    syncSourcesCount: 3,
  });
  assert.equal(complete.score, 100);
  assert.equal(complete.label, 'Well Calibrated');
});
