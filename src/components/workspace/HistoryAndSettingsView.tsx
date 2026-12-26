import { useEffect, useState } from 'react';
import {
  Trash2,
  CheckCircle2,
  Plus,
  X,
  ArrowRight,
  BookOpen,
  Brain,
  MessageSquare,
  UserCog,
  Volume2,
  VolumeX,
  RefreshCw,
  Download,
  Search,
  History,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { MarkdownText } from '../ui/MarkdownText';
import {
  downloadTextFile,
  formatTranscriptAsMarkdown,
  slugifyFilename,
} from '../../utils/twin-helpers';
import {
  loadVoicePrefs,
  saveVoicePrefs,
  speakWithTwinVoice,
  stopTwinVoice,
  type TwinVoicePrefs,
} from '../../utils/voice-prefs';

export function ConversationHistoryView() {
  const [conversations, setConversations] = useState<
    Array<{
      id: string;
      title: string;
      environment: string;
      channel: string;
      visitorName?: string | null;
      updatedAt: string;
    }>
  >([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; role: string; content: string; createdAt: string; model?: string | null }>
  >([]);
  const [filterEnv, setFilterEnv] = useState<'all' | 'private' | 'public'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const load = async () => {
    const res = await authFetch('/api/private/conversations');
    const json = await res.json();
    setConversations(json.conversations ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const openThread = async (id: string) => {
    setSelectedId(id);
    const res = await authFetch(`/api/private/conversations/${id}/messages`);
    const json = await res.json();
    setMessages(json.messages ?? []);
  };

  const removeThread = async (id: string) => {
    await authFetch(`/api/private/conversations/${id}`, { method: 'DELETE' });
    if (selectedId === id) {
      setSelectedId(null);
      setMessages([]);
    }
    await load();
  };

  const filtered = conversations.filter((c) => {
    const matchEnv = filterEnv === 'all' || c.environment === filterEnv;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.channel.toLowerCase().includes(q) ||
      (c.visitorName ?? '').toLowerCase().includes(q);
    return matchEnv && matchSearch;
  });

  const selectedConversation = conversations.find((c) => c.id === selectedId) ?? null;

  const exportSelectedTranscript = () => {
    if (!selectedConversation) return;
    const md = formatTranscriptAsMarkdown(
      selectedConversation.title,
      messages.map((m) => ({
        role: m.role === 'user' || m.role === 'assistant' ? m.role : 'system',
        text: m.content,
        createdAt: m.createdAt,
      })),
      {
        subtitle: `${selectedConversation.environment} · ${selectedConversation.channel}`,
      }
    );
    downloadTextFile(
      `${slugifyFilename(selectedConversation.title, 'twin-conversation')}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_10px_24px_-10px_rgba(29,78,216,0.7)] shrink-0">
            <History className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Conversation History
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Review, search, and export web and WhatsApp conversations across both environments.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search threads..."
              aria-label="Search conversations"
              className="w-44 pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F131C]/90 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
            {(['all', 'private', 'public'] as const).map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setFilterEnv(env)}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-lg cursor-pointer ${
                  filterEnv === env
                    ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {env}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No matching conversations found.</p>
          ) : (
            filtered.map((conv) => (
              <div
                key={conv.id}
                className={`p-4 flex items-center justify-between gap-3 ${
                  selectedId === conv.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => void openThread(conv.id)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {conv.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 capitalize">
                    {conv.environment} · {conv.channel} · {new Date(conv.updatedAt).toLocaleDateString()}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete conversation ${conv.title}`}
                  onClick={() => void removeThread(conv.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors p-6 min-h-[360px] max-h-[600px] overflow-y-auto">
          {!selectedId ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Select a conversation on the left to inspect or export its full transcript.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {selectedConversation?.title ?? 'Transcript'}
                </p>
                <button
                  type="button"
                  onClick={exportSelectedTranscript}
                  disabled={messages.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 cursor-pointer shrink-0 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export .md</span>
                </button>
              </div>
              {messages.map((m) => (
                <div key={m.id} className="pb-4 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-medium capitalize text-slate-500 mb-1.5">
                    {m.role} {m.model ? `· ${m.model}` : ''} · {new Date(m.createdAt).toLocaleTimeString()}
                  </p>
                  {m.role === 'assistant' ? (
                    <MarkdownText content={m.content} />
                  ) : (
                    <p className="text-sm whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                      {m.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfileAndSettingsView({
  mode,
  onSaved,
  onNavigate,
  onOpenSync,
}: {
  mode: 'profile' | 'settings';
  onSaved?: () => void;
  onNavigate?: (section: string) => void;
  onOpenSync?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [education, setEducation] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [publicDisclosure, setPublicDisclosure] = useState('');
  const [tone, setTone] = useState('');
  const [traits, setTraits] = useState<string[]>([
    'Friendly and approachable',
    'Intelligent and analytical',
    'Natural and conversational',
    'Clear and practical',
    'Confident without arrogance',
    'Respectful and thoughtful',
  ]);
  const [rules, setRules] = useState<string[]>([
    'Never claim to literally be David Okereke or pretend to have human feelings.',
    'Always identify transparently as DavidOkereke AI.',
    'Never invent qualifications, employment history, or project outcomes.',
    'Distinguish completed projects from ongoing projects and concepts.',
    'Admit uncertainty when information is unavailable.',
  ]);
  const [newTrait, setNewTrait] = useState('');
  const [newRule, setNewRule] = useState('');

  // Voice & Delivery Studio (saved locally via voice-prefs helper)
  const [voicePrefs, setVoicePrefs] = useState<TwinVoicePrefs>(() => loadVoicePrefs());
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [previewingVoice, setPreviewingVoice] = useState(false);

  const [defaultModel, setDefaultModel] = useState('gemini-helium');
  const [thinkingLevel, setThinkingLevel] = useState('low');
  const [authorizedNumbers, setAuthorizedNumbers] = useState('');
  const [publicGreeting, setPublicGreeting] = useState('');

  const [integrations, setIntegrations] = useState<
    Array<{ id: string; name: string; category: string; status: string; description: string }>
  >([]);
  const [contacts, setContacts] = useState<
    Array<{ id: string; name: string; email: string; inquiryType: string; message: string; status: string }>
  >([]);
  const [exportingBackup, setExportingBackup] = useState(false);

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/export');
      if (!res.ok) throw new Error('Could not export backup.');
      const data = await res.json();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `davidokereke-ai-backup-${stamp}.json`,
        JSON.stringify(data, null, 2),
        'application/json;charset=utf-8'
      );
      setNotice('Portable twin backup downloaded (profile, rules, knowledge, memories, projects, tasks & sync sources).');
    } catch {
      setError('Failed to download twin backup.');
    } finally {
      setExportingBackup(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/private/settings');
      const json = await res.json();
      const p = json.profile;
      const pref = json.preferences;
      if (p) {
        setFullName(p.fullName ?? '');
        setHeadline(p.headline ?? '');
        setBio(p.bio ?? '');
        setEducation(p.education ?? '');
        setPortfolioUrl(p.portfolioUrl ?? '');
        setGithubUrl(p.githubUrl ?? '');
        setLinkedinUrl(p.linkedinUrl ?? '');
        setPublicDisclosure(p.personalityConfig?.publicDisclosure ?? '');
        setTone(p.personalityConfig?.tone ?? '');
        if (Array.isArray(p.personalityConfig?.traits) && p.personalityConfig.traits.length > 0) {
          setTraits(p.personalityConfig.traits);
        }
        if (Array.isArray(p.personalityConfig?.rules) && p.personalityConfig.rules.length > 0) {
          setRules(p.personalityConfig.rules);
        }
      }
      if (pref) {
        setDefaultModel(pref.defaultModel ?? 'gemini-helium');
        setThinkingLevel(pref.thinkingLevel ?? 'low');
        setPublicGreeting(pref.publicGreeting ?? '');
        setAuthorizedNumbers((pref.authorizedWhatsappNumbers ?? []).join(', '));
      }
      setIntegrations(json.integrations ?? []);
      setContacts(json.contacts ?? []);
    } catch {
      setError('Failed to load configuration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setAvailableVoices(list);
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      stopTwinVoice();
    };
  }, []);

  const handlePreviewVoice = () => {
    if (previewingVoice) {
      stopTwinVoice();
      setPreviewingVoice(false);
      return;
    }
    setPreviewingVoice(true);
    const { started } = speakWithTwinVoice(voicePrefs.greetingText, {
      overridePrefs: voicePrefs,
      onRealEnd: () => setPreviewingVoice(false),
    });
    window.setTimeout(() => setPreviewingVoice(false), started ? 6500 : 2500);
  };

  const handleSaveVoicePrefs = () => {
    saveVoicePrefs(voicePrefs);
    setNotice('Voice & delivery preferences saved. The avatar greeting and read-aloud replies will use them right away.');
    setError(null);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const res = await authFetch('/api/private/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName,
        headline,
        bio,
        education,
        portfolioUrl,
        githubUrl,
        linkedinUrl,
        personalityConfig: {
          tone,
          traits: traits.map((t) => t.trim()).filter(Boolean).slice(0, 15),
          rules: rules.map((r) => r.trim()).filter(Boolean).slice(0, 15),
          publicDisclosure,
        },
      }),
    });
    if (!res.ok) {
      setError('Could not save profile.');
      return;
    }
    setNotice('Training rules, tone, and profile saved. New chats will follow them immediately.');
    onSaved?.();
  };

  const addTrait = () => {
    const clean = newTrait.trim();
    if (!clean || traits.length >= 15) return;
    setTraits((prev) => [...prev, clean]);
    setNewTrait('');
  };

  const addRule = () => {
    const clean = newRule.trim();
    if (!clean || rules.length >= 15) return;
    setRules((prev) => [...prev, clean]);
    setNewRule('');
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const numbers = authorizedNumbers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await authFetch('/api/private/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        defaultModel,
        thinkingLevel,
        publicGreeting,
        authorizedWhatsappNumbers: numbers,
      }),
    });
    if (!res.ok) {
      setError('Could not save settings.');
      return;
    }
    setNotice('AI model and WhatsApp authorization preferences saved.');
    onSaved?.();
  };

  const updateInquiryStatus = async (id: string, status: string) => {
    await authFetch(`/api/private/contacts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  if (loading) {
    return <p className="text-sm text-slate-500 py-8">Loading configuration...</p>;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-3.5">
        <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_10px_24px_-10px_rgba(29,78,216,0.7)] shrink-0">
          {mode === 'profile' ? (
            <UserCog className="w-5 h-5" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
          )}
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#111315] dark:text-white">
            {mode === 'profile' ? 'Train Your Twin' : 'Integrations & Settings'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {mode === 'profile'
              ? 'Shape how DavidOkereke AI speaks, what it always mentions, what it must never share, and keep it updated from LinkedIn, portfolio, and GitHub.'
              : 'Manage AI model defaults, Twilio WhatsApp authorization, storage status, and collaboration inquiries.'}
          </p>
        </div>
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {mode === 'profile' ? (
        <div className="space-y-8 max-w-4xl">
          {/* 5 Clear Ways to Train Your Twin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              {
                icon: UserCog,
                title: '1. Rules & Tone',
                desc: 'Edit traits & always/never rules below.',
                onClick: null as (() => void) | null,
              },
              {
                icon: RefreshCw,
                title: '2. Sync Sources',
                desc: 'Pull from LinkedIn, portfolio & GitHub.',
                onClick: onOpenSync ? onOpenSync : onNavigate ? () => onNavigate('knowledge') : null,
              },
              {
                icon: BookOpen,
                title: '3. Knowledge & Docs',
                desc: 'Add verified facts or upload .txt / .md.',
                onClick: onNavigate ? () => onNavigate('knowledge') : null,
              },
              {
                icon: Brain,
                title: '4. Memory Layers',
                desc: 'Permanent, working & episodic context.',
                onClick: onNavigate ? () => onNavigate('memory') : null,
              },
              {
                icon: MessageSquare,
                title: '5. Test Responses',
                desc: 'Chat live to verify your updates.',
                onClick: onNavigate ? () => onNavigate('chat') : null,
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.title}
                  type="button"
                  disabled={!step.onClick}
                  onClick={() => step.onClick?.()}
                  className={`panel-accent-top p-4 rounded-2xl border text-left transition-all ${
                    step.onClick
                      ? 'border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 hover:border-[#1D4ED8]/50 hover:-translate-y-0.5 cursor-pointer'
                      : 'border-[#1D4ED8]/45 bg-blue-50/60 dark:bg-blue-950/25 cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" aria-hidden="true" />
                    {step.onClick && <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
                  </div>
                  <p className="text-xs font-semibold text-[#111315] dark:text-white">{step.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {step.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={saveProfile}
            className="panel-accent-top p-6 rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] space-y-6"
          >
            {/* Response Rules & Boundaries */}
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111315] dark:text-white">
                  Response Rules &amp; Boundaries ({rules.length} / 15)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tell your twin exact instructions to follow every time it answers (for example: &ldquo;Always keep replies concise and well structured&rdquo; or &ldquo;Never quote personal finances publicly&rdquo;).
                </p>
              </div>
              <div className="space-y-2">
                {rules.map((rule, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2"
                  >
                    <input
                      value={rule}
                      onChange={(e) =>
                        setRules((prev) => prev.map((r, i) => (i === idx ? e.target.value : r)))
                      }
                      aria-label={`Response rule ${idx + 1}`}
                      className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      aria-label="Remove rule"
                      onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addRule();
                    }
                  }}
                  placeholder="Add a new always/never response rule..."
                  className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={addRule}
                  disabled={rules.length >= 15 || !newRule.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Rule</span>
                </button>
              </div>
            </div>

            {/* Personality Traits */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111315] dark:text-white">
                  Personality Traits ({traits.length} / 15)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Define how your twin should sound across public and private chats.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {traits.map((trait, idx) => (
                  <span
                    key={`${trait}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] text-[#111315] dark:text-slate-200"
                  >
                    <span>{trait}</span>
                    <button
                      type="button"
                      aria-label={`Remove trait ${trait}`}
                      onClick={() => setTraits((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newTrait}
                  onChange={(e) => setNewTrait(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTrait();
                    }
                  }}
                  placeholder="Add a trait (e.g. Direct and solution-focused)..."
                  className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={addTrait}
                  disabled={traits.length >= 15 || !newTrait.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Trait</span>
                </button>
              </div>
            </div>

            {/* Identity & Public Links */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <h3 className="text-sm font-semibold text-[#111315] dark:text-white">
                Public Identity &amp; Voice
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-name" className="block text-xs font-medium mb-1">
                    Full Name
                  </label>
                  <input
                    id="prof-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-edu" className="block text-xs font-medium mb-1">
                    Education Line
                  </label>
                  <input
                    id="prof-edu"
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="prof-headline" className="block text-xs font-medium mb-1">
                  Professional Headline
                </label>
                <input
                  id="prof-headline"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="prof-bio" className="block text-xs font-medium mb-1">
                  Verified Public Bio
                </label>
                <textarea
                  id="prof-bio"
                  rows={4}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="prof-portfolio" className="block text-xs font-medium mb-1">
                    Portfolio URL
                  </label>
                  <input
                    id="prof-portfolio"
                    type="url"
                    placeholder="https://..."
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-github" className="block text-xs font-medium mb-1">
                    GitHub URL
                  </label>
                  <input
                    id="prof-github"
                    type="url"
                    placeholder="https://github.com/..."
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-linkedin" className="block text-xs font-medium mb-1">
                    LinkedIn URL
                  </label>
                  <input
                    id="prof-linkedin"
                    type="url"
                    placeholder="https://linkedin.com/in/..."
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="prof-tone" className="block text-xs font-medium mb-1">
                  Communication Style Summary
                </label>
                <input
                  id="prof-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  placeholder="e.g. Clear, warm, analytical, and practical"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="prof-disclosure" className="block text-xs font-medium mb-1">
                  Public AI Transparency Disclosure
                </label>
                <input
                  id="prof-disclosure"
                  value={publicDisclosure}
                  onChange={(e) => setPublicDisclosure(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-blue-800 dark:hover:bg-blue-500 rounded-xl transition-colors cursor-pointer"
            >
              Save Twin Training &amp; Profile
            </button>
          </form>

          {/* Voice & Delivery Studio */}
          <section className="panel-accent-top p-6 rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111315] dark:text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" aria-hidden="true" />
                  <span>Voice &amp; Delivery Studio</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Customize how your digital twin sounds when reading replies aloud and greeting visitors.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePreviewVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] hover:border-[#1D4ED8]/60 hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
              >
                {previewingVoice ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Stop Preview</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Preview Voice</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label htmlFor="voice-select" className="block text-xs font-medium mb-1.5">
                  Preferred Voice
                </label>
                <select
                  id="voice-select"
                  value={voicePrefs.voiceURI}
                  onChange={(e) =>
                    setVoicePrefs((prev) => ({ ...prev, voiceURI: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                >
                  <option value="">Auto-select natural English</option>
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="voice-rate" className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span>Speaking Speed</span>
                  <span className="font-mono-nums text-slate-500 dark:text-slate-400">
                    {voicePrefs.rate.toFixed(2)}×
                  </span>
                </label>
                <input
                  id="voice-rate"
                  type="range"
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  value={voicePrefs.rate}
                  onChange={(e) =>
                    setVoicePrefs((prev) => ({ ...prev, rate: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-[#1D4ED8] mt-2 cursor-pointer"
                />
              </div>

              <div>
                <label htmlFor="voice-pitch" className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span>Tone Pitch</span>
                  <span className="font-mono-nums text-slate-500 dark:text-slate-400">
                    {voicePrefs.pitch.toFixed(2)}
                  </span>
                </label>
                <input
                  id="voice-pitch"
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.01}
                  value={voicePrefs.pitch}
                  onChange={(e) =>
                    setVoicePrefs((prev) => ({ ...prev, pitch: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-[#1D4ED8] mt-2 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label htmlFor="voice-greeting" className="block text-xs font-medium mb-1.5">
                Avatar Spoken Greeting
              </label>
              <textarea
                id="voice-greeting"
                rows={2}
                maxLength={320}
                value={voicePrefs.greetingText}
                onChange={(e) =>
                  setVoicePrefs((prev) => ({ ...prev, greetingText: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 max-w-2xl">
                Browser voice controls tune delivery today; cloning David&apos;s actual recorded voice requires connecting a dedicated voice-cloning service (such as ElevenLabs, PlayHT, or Google Cloud Chirp) with clean audio samples and server-side API credentials.
              </p>
              <button
                type="button"
                onClick={handleSaveVoicePrefs}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-blue-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                Save Voice Preferences
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-8 max-w-4xl">
          {/* Portable Twin Backup Card */}
          <section className="panel-accent-top p-5 sm:p-6 rounded-2xl border border-blue-200/75 dark:border-blue-500/25 bg-gradient-to-r from-white via-blue-50/40 to-white dark:from-[#0F131C]/95 dark:via-blue-950/20 dark:to-[#0F131C]/95 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_14px_34px_-24px_rgba(29,78,216,0.2)]">
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Portable Twin Backup
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                Download a clean JSON snapshot of your profile, training rules, knowledge entries, memories, projects, tasks, and connected sync sources. Server credentials and raw vectors are excluded.
              </p>
            </div>
            <button
              type="button"
              disabled={exportingBackup}
              onClick={() => void handleExportBackup()}
              className="btn-shine relative overflow-hidden inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.7)] hover:brightness-110 transition cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-center"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportingBackup ? 'Preparing...' : 'Export Backup (JSON)'}</span>
            </button>
          </section>

          {/* Integrations Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {integrations.map((item) => (
              <div
                key={item.id}
                className="p-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <span
                    className={`text-xs font-medium ${
                      item.status === 'connected'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.status === 'requires_env'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {item.status === 'connected'
                      ? 'Configured'
                      : item.status === 'requires_env'
                        ? 'Needs Secrets'
                        : 'Planned'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>

          <form
            onSubmit={saveSettings}
            className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors space-y-4"
          >
            <h3 className="text-sm font-semibold">AI Engine &amp; WhatsApp Authorization</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-model" className="block text-xs font-medium mb-1">
                  Default Model
                </label>
                <select
                  id="set-model"
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                >
                  <option value="gemini-helium">gemini-helium (Default balanced)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast lightweight)</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-think" className="block text-xs font-medium mb-1">
                  Reasoning Depth
                </label>
                <select
                  id="set-think"
                  value={thinkingLevel}
                  onChange={(e) => setThinkingLevel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                >
                  <option value="minimal">Minimal (Fastest)</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="set-wa" className="block text-xs font-medium mb-1">
                Authorized Private WhatsApp Numbers (comma-separated E.164, e.g. +2348012345678)
              </label>
              <input
                id="set-wa"
                value={authorizedNumbers}
                onChange={(e) => setAuthorizedNumbers(e.target.value)}
                placeholder="+234..."
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
              <p className="mt-1 text-xs text-slate-500">
                Twilio webhook endpoint: <code className="font-mono">/api/webhooks/twilio/whatsapp</code> (credentials stay strictly in server Secrets).
              </p>
            </div>
            <div>
              <label htmlFor="set-greeting" className="block text-xs font-medium mb-1">
                Public Representative Greeting
              </label>
              <textarea
                id="set-greeting"
                rows={2}
                value={publicGreeting}
                onChange={(e) => setPublicGreeting(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer"
            >
              Save Settings
            </button>
          </form>

          {/* Collaboration Inquiries Inbox */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Public Inquiries Inbox ({contacts.length})</h3>
            {contacts.length === 0 ? (
              <p className="text-sm text-slate-500">No collaboration inquiries received yet.</p>
            ) : (
              <div className="space-y-3">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {c.name} <span className="font-normal text-slate-500">({c.email})</span>
                      </p>
                      <select
                        aria-label={`Status for inquiry from ${c.name}`}
                        value={c.status}
                        onChange={(e) => void updateInquiryStatus(c.id, e.target.value)}
                        className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] capitalize"
                      >
                        <option value="new">New</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="replied">Replied</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                    <p className="text-xs text-[#1D4ED8] dark:text-sky-400 capitalize mb-1.5">
                      {c.inquiryType}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{c.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
