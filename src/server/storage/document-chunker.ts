export interface TextChunk {
  index: number;
  content: string;
  tokenEstimate: number;
}

/**
 * Deterministic overlapping text chunker for RAG indexing.
 * Approximates ~4 chars per token without external tokenizer dependencies.
 */
export function chunkText(
  rawText: string,
  options: { maxChars?: number; overlapChars?: number } = {}
): TextChunk[] {
  const maxChars = Math.max(200, options.maxChars ?? 1100);
  const overlapChars = Math.min(Math.floor(maxChars / 2), Math.max(0, options.overlapChars ?? 180));

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];

  const chunks: TextChunk[] = [];
  let cursor = 0;
  let index = 0;

  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + maxChars);

    // Prefer breaking on a paragraph or sentence boundary if not at the end.
    if (end < normalized.length) {
      const paragraphBreak = normalized.lastIndexOf('\n\n', end);
      const sentenceBreak = normalized.lastIndexOf('. ', end);
      const minAcceptable = cursor + Math.floor(maxChars * 0.55);

      if (paragraphBreak >= minAcceptable) {
        end = paragraphBreak;
      } else if (sentenceBreak >= minAcceptable) {
        end = sentenceBreak + 1;
      }
    }

    const slice = normalized.slice(cursor, end).trim();
    if (slice.length > 0) {
      chunks.push({
        index,
        content: slice,
        tokenEstimate: Math.max(1, Math.ceil(slice.length / 4)),
      });
      index += 1;
    }

    if (end >= normalized.length) break;
    cursor = Math.max(cursor + 1, end - overlapChars);
  }

  return chunks;
}
