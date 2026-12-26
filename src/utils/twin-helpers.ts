export interface ExportableMessage {
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt?: string | Date;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface TwinReadinessInput {
  knowledgeCount: number;
  publicKnowledgeCount: number;
  memoryCount: number;
  rulesCount: number;
  projectCount: number;
  hasBio: boolean;
  syncSourcesCount?: number;
}

export interface TwinReadinessResult {
  score: number;
  label: string;
  nextTip: string;
  breakdown: {
    knowledge: number;
    memory: number;
    rules: number;
    profile: number;
  };
}

/**
 * Strips Markdown syntax so browser TTS reads responses cleanly and naturally.
 */
export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Formats a chat conversation into a clean Markdown document suitable for download.
 */
export function formatTranscriptAsMarkdown(
  title: string,
  messages: ExportableMessage[],
  options?: { subtitle?: string; exportedAt?: Date }
): string {
  const exportedAt = options?.exportedAt ?? new Date();
  const headerLines = [
    `# ${title.trim() || 'DavidOkereke AI Conversation'}`,
    '',
    options?.subtitle ? `> ${options.subtitle.trim()}` : null,
    `Exported: ${exportedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    '',
    '---',
    '',
  ].filter((line): line is string => line !== null);

  if (messages.length === 0) {
    return `${headerLines.join('\n')}_No messages recorded._\n`;
  }

  const body = messages.map((msg) => {
    const speaker =
      msg.role === 'user'
        ? 'You'
        : msg.role === 'assistant'
          ? "David's Digital Twin"
          : 'System';
    const stamp = msg.createdAt
      ? ` · ${new Date(msg.createdAt).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : '';
    return `### ${speaker}${stamp}\n\n${msg.text.trim()}\n`;
  });

  return `${headerLines.join('\n')}${body.join('\n---\n\n')}`;
}

/**
 * Converts an arbitrary title into a safe lowercase filename slug.
 */
export function slugifyFilename(value: string, fallback = 'davidokereke-ai-export'): string {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || fallback;
}

/**
 * Triggers a browser file download safely without leaving dangling DOM nodes or blob URLs.
 */
export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Cycles task status: todo -> in_progress -> done -> todo.
 */
export function getNextTaskStatus(current: string): TaskStatus {
  if (current === 'todo') return 'in_progress';
  if (current === 'in_progress') return 'done';
  return 'todo';
}

/**
 * Computes a 0-100 readiness indicator showing how thoroughly the digital twin is trained.
 */
export function computeTwinReadinessScore(input: TwinReadinessInput): TwinReadinessResult {
  const knowledge = Math.min(35, Math.round((Math.min(input.knowledgeCount, 12) / 12) * 30) + (input.publicKnowledgeCount > 0 ? 5 : 0));
  const memory = Math.min(25, Math.round((Math.min(input.memoryCount, 8) / 8) * 25));
  const rules = Math.min(20, Math.round((Math.min(input.rulesCount, 4) / 4) * 20));
  const profileBase = (input.hasBio ? 8 : 0) + Math.min(8, Math.round((Math.min(input.projectCount, 4) / 4) * 8)) + ((input.syncSourcesCount ?? 0) > 0 ? 4 : 0);
  const profile = Math.min(20, profileBase);

  const score = Math.min(100, knowledge + memory + rules + profile);

  let label = 'Getting Started';
  if (score >= 85) label = 'Well Calibrated';
  else if (score >= 65) label = 'Strong Foundation';
  else if (score >= 40) label = 'Growing Steadily';

  let nextTip = 'Keep running periodic LinkedIn and portfolio syncs to stay current.';
  if (input.publicKnowledgeCount === 0) {
    nextTip = 'Add at least one public knowledge entry so visitors get grounded answers.';
  } else if (input.rulesCount < 2) {
    nextTip = 'Add tone and behavior rules in Train Twin to refine how your twin responds.';
  } else if (input.memoryCount < 4) {
    nextTip = 'Save durable facts in Memory so your twin retains personal context.';
  } else if (input.knowledgeCount < 8) {
    nextTip = 'Upload notes or sync your portfolio to broaden your twin’s expertise.';
  } else if ((input.syncSourcesCount ?? 0) === 0) {
    nextTip = 'Connect a LinkedIn, portfolio, or GitHub source for periodic updates.';
  }

  return {
    score,
    label,
    nextTip,
    breakdown: { knowledge, memory, rules, profile },
  };
}
