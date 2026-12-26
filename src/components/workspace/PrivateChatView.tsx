import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Send,
  RotateCcw,
  AlertCircle,
  ShieldPlus,
  Sparkles,
  RefreshCw,
  ClipboardPaste,
  BookOpen,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Download,
  Mic,
  MicOff,
} from 'lucide-react';
import { MarkdownText } from '../ui/MarkdownText';
import { SafeImage } from '../ui/SafeImage';
import { PROJECT_IMAGES } from '../../shared/constants';
import { streamTwinChat, type ChatCitation } from '../../utils/stream-chat';
import { speakWithTwinVoice, stopTwinVoice } from '../../utils/voice-prefs';
import {
  downloadTextFile,
  formatTranscriptAsMarkdown,
  slugifyFilename,
  stripMarkdownForSpeech,
} from '../../utils/twin-helpers';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { authFetch } from '../../lib/firebase';

interface MessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
  showSyncCard?: boolean;
}

interface PrivateChatViewProps {
  greeting?: string;
  onActionProposed?: () => void;
  onOpenSync?: (showPaste?: boolean) => void;
}

const PRIVATE_PROMPTS = [
  'Update my knowledge base from my portfolio and GitHub',
  'Help me plan my priorities today based on my active tasks.',
  'Summarize my goals and recent architecture decisions.',
  'Draft a concise collaboration reply to a prospective client.',
];

function isSyncRequest(text: string): boolean {
  const lower = text.toLowerCase();
  const hasAction =
    /\b(update|sync|refresh|import|pull|fetch|retrain|train|check)\b/.test(lower);
  const hasTarget =
    /\b(knowledge\s*base|linkedin|portfolio|github|website|profile|sources|resume|cv)\b/.test(
      lower
    );
  return hasAction && hasTarget;
}

export function PrivateChatView({
  greeting,
  onActionProposed,
  onOpenSync,
}: PrivateChatViewProps) {
  const [messages, setMessages] = useState<MessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        greeting ??
        'Welcome back, David. Your private knowledge base, three-layer memory, active projects, and personal tasks are loaded. You can also ask me to **update your knowledge base from your LinkedIn, portfolio, or GitHub** anytime.',
    },
  ]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const voiceInput = useVoiceInput({
    onTranscript: (spoken) => {
      setInput((prev) => (prev ? `${prev.trim()} ${spoken}` : spoken));
    },
  });

  const stopSpeech = () => {
    if (speechTimerRef.current) {
      clearTimeout(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    stopTwinVoice();
    setSpeakingId(null);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 1 && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  const toggleSpeak = (msg: MessageItem) => {
    if (speakingId === msg.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const clean = stripMarkdownForSpeech(msg.content);
    if (!clean) return;
    setSpeakingId(msg.id);
    speakWithTwinVoice(clean, {
      onRealEnd: () => setSpeakingId(null),
    });
    const estimatedMs = Math.min(24000, Math.max(4000, clean.length * 68));
    speechTimerRef.current = setTimeout(() => setSpeakingId(null), estimatedMs);
  };

  const copyReply = async (msg: MessageItem) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const exportSession = () => {
    const md = formatTranscriptAsMarkdown(
      'DavidOkereke AI — Private Workspace Session',
      messages.map((m) => ({ role: m.role, text: m.content })),
      { subtitle: 'Owner private session transcript' }
    );
    downloadTextFile(`${slugifyFilename('private-twin-session')}.md`, md, 'text/markdown;charset=utf-8');
  };

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || isStreaming) return;
    setError(null);
    setActionNotice(null);
    setInput('');

    const triggeredSync = isSyncRequest(text);
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: text },
      { id: assistantId, role: 'assistant', content: '', showSyncCard: triggeredSync },
    ]);
    setIsStreaming(true);

    let streamed = '';
    await streamTwinChat({
      endpoint: '/api/private/chat/stream',
      message: text,
      conversationId,
      requireAuth: true,
      onDelta: (chunk) => {
        streamed += chunk;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: streamed } : m))
        );
      },
      onDone: (payload) => {
        setConversationId(payload.conversationId);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: payload.reply,
                  citations: payload.citations,
                  showSyncCard: triggeredSync,
                }
              : m
          )
        );
        setIsStreaming(false);
      },
      onError: (msg) => {
        setError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        setIsStreaming(false);
      },
    });
  };

  const proposeMemoryFromReply = async (content: string) => {
    setActionNotice(null);
    try {
      const res = await authFetch('/api/private/actions', {
        method: 'POST',
        body: JSON.stringify({
          actionType: 'save_memory',
          title: 'Save insight to episodic memory',
          summary: content.slice(0, 220),
          payload: {
            layer: 'episodic',
            visibility: 'private',
            content: content.slice(0, 1200),
          },
        }),
      });
      if (!res.ok) throw new Error('Could not queue approval.');
      setActionNotice('Queued in Approval Center for your explicit confirmation.');
      onActionProposed?.();
    } catch {
      setError('Failed to create approval request.');
    }
  };

  const saveAsKnowledgeFact = async (content: string) => {
    setActionNotice(null);
    setError(null);
    try {
      const titleLine = content.replace(/[#*_`]/g, '').split('\n').find((l) => l.trim().length > 6)?.trim() ?? 'Private chat note';
      const res = await authFetch('/api/private/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Important decisions and experiences',
          title: titleLine.slice(0, 100),
          content: content.slice(0, 4000),
          visibility: 'private',
          source: 'Saved from private chat',
          verified: true,
        }),
      });
      if (!res.ok) throw new Error('Could not save knowledge entry.');
      setActionNotice('Saved directly to your private Knowledge Base & vector indexed!');
      onActionProposed?.();
    } catch {
      setError('Failed to save knowledge entry.');
    }
  };

  return (
    <div className="panel-accent-top relative flex flex-col h-[calc(100vh-10.5rem)] min-h-[560px] rounded-3xl border border-slate-200/85 dark:border-slate-700/75 bg-white/92 dark:bg-[#0F131C]/90 backdrop-blur-xl shadow-[0_24px_60px_-30px_rgba(29,78,216,0.28)] overflow-hidden">
      {/* Studio Header */}
      <div className="relative px-6 py-4 bg-gradient-to-r from-white/90 via-blue-50/35 to-white/90 dark:from-[#121826]/90 dark:via-blue-950/20 dark:to-[#121826]/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <span
              aria-hidden="true"
              className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-[#1D4ED8] via-[#0EA5E9] to-[#F59E0B] opacity-75 blur-[2px]"
            />
            <SafeImage
              src={PROJECT_IMAGES.davidPortrait}
              alt="David's Private Twin"
              fallbackTitle="DO"
              className="relative w-10 h-10 rounded-full object-cover object-top border border-white dark:border-slate-900"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#121826]"
            />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>Private AI Workspace</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Full private knowledge, 3-layer memory, tasks &amp; source sync ready
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenSync && (
            <button
              type="button"
              onClick={() => onOpenSync(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-blue-200 dark:border-blue-500/35 bg-blue-50/70 dark:bg-blue-500/15 text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sync Sources</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportSession}
            title="Export chat transcript (.md)"
            aria-label="Export chat transcript"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Export</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setConversationId(undefined);
              setError(null);
              setActionNotice(null);
              setMessages([
                {
                  id: `welcome-${Date.now()}`,
                  role: 'assistant',
                  content:
                    greeting ??
                    'New private session started. Ask anything about your projects, goals, tasks, or ask me to sync updates from LinkedIn/portfolio.',
                },
              ]);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New session</span>
          </button>
        </div>
        <div className="hairline-gradient absolute bottom-0 inset-x-0" aria-hidden="true" />
      </div>

      {/* Chat Transcript */}
      <div
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 space-y-5 bg-diamond-grid"
      >
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} gap-2.5`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4.5 py-3.5 shadow-sm ${
                msg.role === 'user'
                  ? 'rounded-br-sm bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_12px_26px_-14px_rgba(29,78,216,0.75)]'
                  : 'rounded-bl-sm bg-white/95 dark:bg-[#151B27]/95 border border-slate-200/80 dark:border-slate-700/70 text-[#111315] dark:text-slate-100'
              }`}
            >
              {msg.role === 'assistant' ? (
                msg.content ? (
                  <MarkdownText content={msg.content} />
                ) : (
                  <div className="flex items-center gap-2 py-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {[0, 0.16, 0.32].map((d, idx) => (
                        <span
                          key={idx}
                          className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] dark:bg-sky-400"
                          style={{ animation: `typingBounce 1.1s ease-in-out ${d}s infinite` }}
                        />
                      ))}
                    </span>
                    <span>Thinking through your knowledge &amp; memory...</span>
                  </div>
                )
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
              )}

              {msg.role === 'assistant' && msg.content && msg.id !== 'welcome' && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate max-w-full">
                    {msg.citations?.length
                      ? `Context: ${msg.citations.map((c) => c.title).join(' · ')}`
                      : 'Private workspace turn'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleSpeak(msg)}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer"
                    >
                      {speakingId === msg.id ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-sky-400" aria-hidden="true" />
                          <span className="text-[#1D4ED8] dark:text-sky-400">Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Speak</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyReply(msg)}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveAsKnowledgeFact(msg.content)}
                      className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save as KB Fact</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void proposeMemoryFromReply(msg.content)}
                      className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <ShieldPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Propose as memory</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Inline Sync Action Card triggered by asking the twin to update its knowledge base */}
            {msg.showSyncCard && onOpenSync && (
              <div className="max-w-[85%] rounded-2xl border border-amber-300/75 dark:border-amber-500/35 bg-gradient-to-r from-amber-50/90 via-white to-blue-50/75 dark:from-amber-950/25 dark:via-[#121826] dark:to-blue-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                    <span>Ready to refresh your Knowledge Base?</span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Check your GitHub/Portfolio automatically or paste LinkedIn updates for review before saving.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSync(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Paste LinkedIn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSync(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Sync Studio</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        ))}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3.5 rounded-xl bg-red-50/95 dark:bg-red-950/45 text-xs text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/45 text-xs text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60"
          >
            {actionNotice}
          </div>
        )}
      </div>

      {/* 2x2 Elevated Starter Prompt Cards */}
      {messages.length <= 2 && (
        <div className="px-5 sm:px-6 pb-3 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRIVATE_PROMPTS.map((prompt, idx) => (
            <button
              key={prompt}
              type="button"
              disabled={isStreaming}
              onClick={() => void sendMessage(prompt)}
              className="group flex items-start gap-2.5 p-3 text-left text-xs font-medium rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-white/90 dark:bg-[#141A26]/85 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/50 hover:shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="font-mono text-[10px] font-bold text-blue-700 dark:text-sky-400 bg-blue-50 dark:bg-blue-500/15 px-1.5 py-0.5 rounded-md shrink-0">
                0{idx + 1}
              </span>
              <span className="leading-snug">{prompt}</span>
            </button>
          ))}
        </div>
      )}

      {voiceInput.error && (
        <div className="px-5 py-2 bg-amber-50/90 dark:bg-amber-950/30 border-t border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
          <span>{voiceInput.error}</span>
          <button
            type="button"
            onClick={voiceInput.clearError}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0D121D]/85 backdrop-blur-md flex items-center gap-2.5"
      >
        <label htmlFor="private-chat-input" className="sr-only">
          Message your private digital twin
        </label>
        <input
          id="private-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            voiceInput.listening
              ? 'Listening... speak your message'
              : "Ask your twin, plan tasks, or say 'Update my knowledge base from LinkedIn'..."
          }
          className={`flex-1 px-4 py-2.5 text-sm rounded-xl border bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/50 focus:border-[#1D4ED8] ${
            voiceInput.listening
              ? 'border-rose-400 ring-2 ring-rose-300/60 dark:ring-rose-500/40'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        />
        {voiceInput.supported && (
          <button
            type="button"
            onClick={voiceInput.toggle}
            aria-label={voiceInput.listening ? 'Stop voice input' : 'Dictate message with microphone'}
            aria-pressed={voiceInput.listening}
            title={voiceInput.listening ? 'Stop listening' : 'Dictate message'}
            className={`p-2.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
              voiceInput.listening
                ? 'border-rose-400 bg-rose-500 text-white animate-pulse shadow-[0_8px_20px_-8px_rgba(244,63,94,0.8)]'
                : 'border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-500/60 hover:text-blue-700 dark:hover:text-sky-400'
            }`}
          >
            {voiceInput.listening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="submit"
          disabled={isStreaming || !input.trim()}
          className="btn-shine relative overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_24px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>{isStreaming ? 'Sending' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
}
