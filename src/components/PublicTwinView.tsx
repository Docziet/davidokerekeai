import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SafeImage } from './ui/SafeImage';
import { ThemeToggle } from './ui/ThemeToggle';
import { MarkdownText } from './ui/MarkdownText';
import { SpotlightCard } from './ui/SpotlightCard';
import { PUBLIC_SUGGESTED_QUESTIONS, PROJECT_IMAGES } from '../shared/constants';
import { PORTFOLIO_LINKS } from '../shared/portfolioAssets';
import { streamTwinChat, type ChatCitation } from '../utils/stream-chat';
import { buildApiUrl } from '../lib/api';
import { speakWithTwinVoice, stopTwinVoice } from '../utils/voice-prefs';
import {
  downloadTextFile,
  formatTranscriptAsMarkdown,
  slugifyFilename,
  stripMarkdownForSpeech,
} from '../utils/twin-helpers';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { TwinAvatarStage, type TwinVisualState } from './twin3d/TwinAvatarStage';

interface PublicProfile {
  fullName: string;
  displayName: string;
  headline: string;
  bio: string;
  location: string;
  education: string;
  avatarUrl: string;
  portfolioUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  publicDisclosure: string;
  publicGreeting: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
}

interface PublicTwinViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  initialQuestion?: string;
  onBackHome: () => void;
  onOpenPrivate: () => void;
}

export function PublicTwinView({
  theme,
  onToggleTheme,
  initialQuestion,
  onBackHome,
  onOpenPrivate,
}: PublicTwinViewProps) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [isStreaming, setIsStreaming] = useState(false);
  const [twinAnimState, setTwinAnimState] = useState<TwinVisualState>('idle');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [hasSentInitial, setHasSentInitial] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const autoSpeakRef = useRef(false);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  const voiceInput = useVoiceInput({
    onTranscript: (spoken) => {
      setInput((prev) => (prev ? `${prev.trim()} ${spoken}` : spoken));
    },
  });

  // Collaboration inquiry form
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqOrg, setInqOrg] = useState('');
  const [inqType, setInqType] = useState<
    'collaboration' | 'recruiting' | 'business' | 'mentorship' | 'general'
  >('collaboration');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqStatus, setInqStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(buildApiUrl('/api/public/profile'))
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.profile) {
          setProfile(data.profile);
          setMessages([
            {
              id: 'greeting',
              role: 'assistant',
              content: data.profile.publicGreeting,
            },
          ]);
        }
      })
      .catch(() => {
        if (!active) return;
        setMessages([
          {
            id: 'greeting-fallback',
            role: 'assistant',
            content:
              "Hello — I'm **DavidOkereke AI**, the digital representation of David Okereke Chidozie. Ask me about his background, education, Datamesolution Technologies, or projects.",
          },
        ]);
      });
    return () => {
      active = false;
      stopTwinVoice();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 1 && chatScrollRef.current) {
      chatScrollRef.current.scrollTo({
        top: chatScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isStreaming]);

  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopSpeech = () => {
    if (speechTimerRef.current) {
      clearTimeout(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    stopTwinVoice();
    setSpeakingMessageId(null);
    if (!isStreaming) setTwinAnimState('idle');
  };

  const toggleSpeakMessage = (msg: ChatMessage) => {
    if (speakingMessageId === msg.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const clean = stripMarkdownForSpeech(msg.content);
    if (!clean) return;
    setSpeakingMessageId(msg.id);
    setTwinAnimState('speaking');
    speakWithTwinVoice(clean, {
      onRealEnd: () => {
        setSpeakingMessageId(null);
        setTwinAnimState('idle');
      },
    });
    // Safety cap so avatar animation stops cleanly even on silent/headless devices
    const estimatedMs = Math.min(24000, Math.max(4000, clean.length * 68));
    speechTimerRef.current = setTimeout(() => {
      setSpeakingMessageId(null);
      setTwinAnimState('idle');
    }, estimatedMs);
  };

  const copyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMessageId(msg.id);
      setTimeout(() => setCopiedMessageId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isStreaming) return;
    stopSpeech();
    setChatError(null);
    setInput('');

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text };
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setIsStreaming(true);
    setTwinAnimState('thinking');

    let streamed = '';
    await streamTwinChat({
      endpoint: '/api/public/chat/stream',
      message: text,
      conversationId,
      onDelta: (chunk) => {
        if (!streamed) setTwinAnimState('speaking');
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
              ? { ...m, content: payload.reply, citations: payload.citations }
              : m
          )
        );
        setIsStreaming(false);
        setTwinAnimState('idle');
        if (autoSpeakRef.current && payload.reply) {
          const clean = stripMarkdownForSpeech(payload.reply);
          if (clean) {
            setSpeakingMessageId(assistantId);
            setTwinAnimState('speaking');
            speakWithTwinVoice(clean, {
              onRealEnd: () => {
                setSpeakingMessageId(null);
                setTwinAnimState('idle');
              },
            });
            const estimatedMs = Math.min(24000, Math.max(4000, clean.length * 68));
            speechTimerRef.current = setTimeout(() => {
              setSpeakingMessageId(null);
              setTwinAnimState('idle');
            }, estimatedMs);
          }
        }
      },
      onError: (errMsg) => {
        setChatError(errMsg);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        setIsStreaming(false);
        setTwinAnimState('idle');
      },
    });
  };

  useEffect(() => {
    if (initialQuestion && profile && !hasSentInitial) {
      setHasSentInitial(true);
      void sendMessage(initialQuestion);
    }
  }, [initialQuestion, profile, hasSentInitial]);

  const resetChat = () => {
    stopSpeech();
    setConversationId(undefined);
    setChatError(null);
    setMessages([
      {
        id: `greeting-${Date.now()}`,
        role: 'assistant',
        content:
          profile?.publicGreeting ??
          "Hello — I'm **DavidOkereke AI**, the digital representation of David Okereke Chidozie.",
      },
    ]);
  };

  const exportTranscript = () => {
    const md = formatTranscriptAsMarkdown(
      'DavidOkereke AI — Public Chat',
      messages.map((m) => ({ role: m.role, text: m.content })),
      { subtitle: 'Public verified knowledge scope' }
    );
    downloadTextFile(`${slugifyFilename('davidokereke-ai-chat')}.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInqStatus(null);
    if (!inqName.trim() || !inqEmail.trim() || inqMessage.trim().length < 10) {
      setInqStatus({
        kind: 'err',
        text: 'Please fill your name, valid email, and at least 10 characters.',
      });
      return;
    }
    setInqSubmitting(true);
    try {
      const res = await fetch(buildApiUrl('/api/public/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inqName.trim(),
          email: inqEmail.trim(),
          organization: inqOrg.trim(),
          inquiryType: inqType,
          message: inqMessage.trim(),
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setInqStatus({ kind: 'err', text: json.error ?? 'Could not submit inquiry.' });
      } else {
        setInqStatus({
          kind: 'ok',
          text: json.message ?? 'Inquiry submitted for David to review.',
        });
        setInqName('');
        setInqEmail('');
        setInqOrg('');
        setInqMessage('');
      }
    } catch {
      setInqStatus({ kind: 'err', text: 'Network error submitting inquiry.' });
    } finally {
      setInqSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] dark:bg-[#090B0E] bg-studio-mesh text-[#111315] dark:text-[#E5E7EB] flex flex-col overflow-x-clip">
      {/* Subtle ambient aurora atmosphere matching the landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 left-[8%] w-[420px] h-[420px] rounded-full bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/16 blur-[125px] animate-aurora"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-[-120px] right-[6%] w-[380px] h-[380px] rounded-full bg-amber-400/12 dark:bg-amber-500/12 blur-[125px] animate-aurora"
        style={{ animationDelay: '-6s' }}
      />

      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-[#FAF8F5]/82 dark:bg-[#090B0E]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onBackHome();
              }}
              aria-label="Back to landing page"
              className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#111315] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <h1 className="font-display text-base font-semibold tracking-tight truncate">
              Public Digital Representative
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onOpenPrivate();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11151E] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Owner Sign In</span>
            </button>
          </div>
        </div>
        <div className="hairline-gradient" aria-hidden="true" />
      </header>

      {/* Transparent AI Representation Notice */}
      <div className="border-b border-slate-200/70 dark:border-slate-800/60 bg-[#F3EFE8]/70 dark:bg-[#0D1119]/80">
        <div className="max-w-6xl mx-auto px-6 py-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Info className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400 shrink-0" aria-hidden="true" />
          <span>
            {profile?.publicDisclosure ??
              'You are interacting with DavidOkereke AI, an AI digital representation of David Okereke Chidozie — not David himself. Private data is strictly inaccessible.'}
          </span>
        </div>
      </div>

      {/* Main Split */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-6xl w-full mx-auto px-6 py-7 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
      >
        {/* Interactive Chat Column */}
        <section
          aria-label="Public digital twin chat"
          className="panel-accent-top lg:col-span-8 flex flex-col rounded-3xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/94 backdrop-blur-xl shadow-[0_24px_64px_-30px_rgba(15,23,42,0.24)] dark:shadow-[0_24px_74px_-30px_rgba(0,0,0,0.7)] overflow-hidden min-h-[620px]"
        >
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <SafeImage
                src={profile?.avatarUrl || PROJECT_IMAGES.davidPortrait}
                alt="DavidOkereke AI avatar"
                fallbackTitle="DO"
                className="w-9 h-9 rounded-full object-cover object-top border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111315] dark:text-white whitespace-nowrap truncate">
                  DavidOkereke AI
                </p>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  Public knowledge scope
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAutoSpeak((prev) => {
                    const next = !prev;
                    if (!next) stopSpeech();
                    return next;
                  });
                }}
                aria-pressed={autoSpeak}
                aria-label={autoSpeak ? 'Disable auto-read replies' : 'Auto-read replies aloud'}
                title={autoSpeak ? 'Disable auto-read replies' : 'Auto-read replies aloud'}
                className={`inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  autoSpeak
                    ? 'border-[#1D4ED8]/45 bg-blue-50 dark:bg-blue-500/15 text-[#1D4ED8] dark:text-sky-300'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {autoSpeak ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{autoSpeak ? 'Auto-read on' : 'Auto-read'}</span>
              </button>
              <button
                type="button"
                onClick={exportTranscript}
                disabled={messages.length === 0}
                title="Download chat transcript (.md)"
                aria-label="Download chat transcript"
                className="inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Export</span>
              </button>
              <button
                type="button"
                onClick={resetChat}
                aria-label="New chat"
                title="New chat"
                className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">New chat</span>
              </button>
            </div>
          </div>

          <div
            ref={chatScrollRef}
            className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 space-y-5 max-h-[540px]"
          >
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-4.5 py-3.5 shadow-sm ${
                      msg.role === 'user'
                        ? 'rounded-br-sm bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_12px_26px_-14px_rgba(29,78,216,0.72)]'
                        : 'rounded-bl-sm bg-[#F5F2EC] dark:bg-[#151B27] border border-slate-200/75 dark:border-slate-800 text-[#111315] dark:text-slate-100'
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
                                className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] dark:bg-blue-400"
                                style={{ animation: `typingBounce 1.1s ease-in-out ${d}s infinite` }}
                              />
                            ))}
                          </span>
                          <span>Thinking through verified context...</span>
                        </div>
                      )
                    ) : (
                      <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    )}

                    {/* Assistant citations & interactive Copy / Read-Aloud actions */}
                    {msg.role === 'assistant' && msg.content && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate max-w-[320px]">
                          {msg.citations && msg.citations.length > 0
                            ? `Sources: ${msg.citations.map((c) => c.title).join(' · ')}`
                            : 'Public verified scope'}
                        </span>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleSpeakMessage(msg)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-[#111315] dark:hover:text-white transition-colors cursor-pointer"
                            aria-label={speakingMessageId === msg.id ? 'Stop reading aloud' : 'Read aloud with avatar animation'}
                          >
                            {speakingMessageId === msg.id ? (
                              <>
                                <VolumeX className="w-3 h-3 text-[#1D4ED8] dark:text-blue-400" aria-hidden="true" />
                                <span className="text-[#1D4ED8] dark:text-blue-400 font-medium">Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3" aria-hidden="true" />
                                <span>Speak</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void copyMessage(msg)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-[#111315] dark:hover:text-white transition-colors cursor-pointer"
                            aria-label="Copy response"
                          >
                            {copiedMessageId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {chatError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}
          </div>

          {/* Suggested Questions */}
          {messages.length <= 2 && (
            <div className="px-5 sm:px-6 pb-3 flex flex-wrap gap-2">
              {PUBLIC_SUGGESTED_QUESTIONS.map((q) => (
                <motion.button
                  key={q}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={isStreaming}
                  onClick={() => void sendMessage(q)}
                  className="px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#141A26] hover:border-[#1D4ED8]/50 hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </motion.button>
              ))}
            </div>
          )}

          {/* Voice Input Notice */}
          {voiceInput.error && (
            <div className="px-5 pb-2 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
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

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 bg-[#FAF8F5]/75 dark:bg-[#0B0F18] flex items-center gap-2.5"
          >
            <label htmlFor="public-chat-input" className="sr-only">
              Ask DavidOkereke AI a question
            </label>
            <input
              id="public-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                voiceInput.listening
                  ? 'Listening... speak your question'
                  : "Ask about David's background, FUTA degree, projects, or Datamesolution..."
              }
              className={`flex-1 px-4 py-2.5 text-sm rounded-xl border bg-white dark:bg-[#121722] text-[#111315] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] transition-shadow ${
                voiceInput.listening
                  ? 'border-rose-400 ring-2 ring-rose-300/60 dark:ring-rose-500/40'
                  : 'border-slate-200 dark:border-slate-700/90'
              }`}
            />
            {voiceInput.supported && (
              <button
                type="button"
                onClick={voiceInput.toggle}
                aria-label={voiceInput.listening ? 'Stop voice input' : 'Dictate question with microphone'}
                aria-pressed={voiceInput.listening}
                title={voiceInput.listening ? 'Stop listening' : 'Speak your question'}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
                  voiceInput.listening
                    ? 'border-rose-400 bg-rose-500 text-white animate-pulse shadow-[0_8px_20px_-8px_rgba(244,63,94,0.8)]'
                    : 'border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#121722] text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8]/50 hover:text-[#1D4ED8] dark:hover:text-sky-400'
                }`}
              >
                {voiceInput.listening ? (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              disabled={isStreaming || !input.trim()}
              aria-label="Send message"
              className={`relative overflow-hidden inline-flex items-center gap-2 px-4.5 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 rounded-xl transition cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0 ${
                input.trim() && !isStreaming ? 'btn-shine shadow-[0_8px_22px_-10px_rgba(29,78,216,0.55)]' : ''
              }`}
            >
              <Send className="relative z-10 w-4 h-4" aria-hidden="true" />
              <span className="relative z-10 hidden sm:inline">{isStreaming ? 'Sending' : 'Send'}</span>
            </motion.button>
          </form>
        </section>

        {/* Right Compact Animated MetaHuman Avatar Identity Rail */}
        <aside className="lg:col-span-4 space-y-6">
          <SpotlightCard
            hoverLift={false}
            spotlightColor="rgba(29, 78, 216, 0.14)"
            className="panel-accent-top p-6 rounded-3xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 backdrop-blur-xl shadow-[0_18px_46px_-28px_rgba(15,23,42,0.22)] text-center"
          >
            <div className="flex flex-col items-center">
              <TwinAvatarStage state={twinAnimState} size="compact" showCaption />

              <h2 className="font-display mt-4 text-lg font-bold tracking-tight text-[#111315] dark:text-white">
                {profile?.fullName ?? 'David Okereke Chidozie'}
              </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile?.location ?? 'Ado-Ekiti, Nigeria'}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Technology entrepreneur, software developer, and educator. Founder &amp; CEO of Datamesolution Technologies.
            </p>

            <div className="mt-5 pt-4 w-full border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-center gap-5 text-xs font-medium text-[#1D4ED8] dark:text-blue-400">
              <a
                href={profile?.portfolioUrl || PORTFOLIO_LINKS.portfolioRepo}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Portfolio
              </a>
              <a
                href={profile?.githubUrl || PORTFOLIO_LINKS.github}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                GitHub
              </a>
              <a
                href={profile?.linkedinUrl || PORTFOLIO_LINKS.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                LinkedIn
              </a>
            </div>
            </div>
          </SpotlightCard>

          {/* Animated Collapsible Collaboration & Inquiries */}
          <div className="panel-accent-top p-6 rounded-3xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 backdrop-blur-xl shadow-[0_18px_46px_-28px_rgba(15,23,42,0.22)]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-display text-sm font-bold text-[#111315] dark:text-white">
                Collaboration &amp; Inquiries
              </h3>
              <button
                type="button"
                onClick={() => setInquiryOpen((o) => !o)}
                className="text-xs font-semibold text-[#1D4ED8] dark:text-sky-400 hover:underline cursor-pointer"
              >
                {inquiryOpen ? 'Hide form' : 'Send inquiry'}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Reach David regarding recruiting, product collaborations, speaking, or Datamesolution business inquiries.
            </p>

            <AnimatePresence initial={false}>
              {inquiryOpen && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleInquirySubmit}
                  className="overflow-hidden"
                >
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div>
                      <label htmlFor="inq-name" className="block text-xs font-medium mb-1">
                        Full Name
                      </label>
                      <input
                        id="inq-name"
                        type="text"
                        required
                        value={inqName}
                        onChange={(e) => setInqName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="inq-email" className="block text-xs font-medium mb-1">
                        Email
                      </label>
                      <input
                        id="inq-email"
                        type="email"
                        required
                        value={inqEmail}
                        onChange={(e) => setInqEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="inq-org" className="block text-xs font-medium mb-1">
                        Organization (optional)
                      </label>
                      <input
                        id="inq-org"
                        type="text"
                        value={inqOrg}
                        onChange={(e) => setInqOrg(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="inq-type" className="block text-xs font-medium mb-1">
                        Topic
                      </label>
                      <select
                        id="inq-type"
                        value={inqType}
                        onChange={(e) => setInqType(e.target.value as typeof inqType)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                      >
                        <option value="collaboration">Collaboration</option>
                        <option value="recruiting">Recruiting</option>
                        <option value="business">Business Enquiry</option>
                        <option value="mentorship">Mentorship / Teaching</option>
                        <option value="general">General</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="inq-msg" className="block text-xs font-medium mb-1">
                        Message
                      </label>
                      <textarea
                        id="inq-msg"
                        rows={3}
                        required
                        value={inqMessage}
                        onChange={(e) => setInqMessage(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8] resize-none"
                      />
                    </div>

                    {inqStatus && (
                      <div
                        role={inqStatus.kind === 'err' ? 'alert' : 'status'}
                        className={`flex items-start gap-2 p-2.5 rounded-xl text-xs ${
                          inqStatus.kind === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {inqStatus.kind === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>{inqStatus.text}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={inqSubmitting}
                      className="btn-shine relative overflow-hidden w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      {inqSubmitting ? 'Submitting...' : 'Submit Inquiry'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </aside>
      </motion.div>
    </div>
  );
}
