import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from './document-chunker';

test('chunkText returns empty array for blank content', () => {
  assert.deepEqual(chunkText('   \n\n  '), []);
});

test('chunkText keeps short content in a single chunk', () => {
  const chunks = chunkText('Datamesolution Technologies was established in August 2021.');
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].index, 0);
  assert.ok(chunks[0].tokenEstimate >= 1);
});

test('chunkText splits long text into overlapping ordered chunks', () => {
  const paragraph = 'David Okereke Chidozie builds practical web and AI systems. '.repeat(28);
  const full = `${paragraph}\n\n${paragraph}`;
  const chunks = chunkText(full, { maxChars: 600, overlapChars: 100 });
  assert.ok(chunks.length >= 3);
  for (let i = 0; i < chunks.length; i++) {
    assert.equal(chunks[i].index, i);
    assert.ok(chunks[i].content.length > 0);
  }
});
