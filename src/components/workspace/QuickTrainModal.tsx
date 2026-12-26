import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  BookOpen,
  Brain,
  CheckSquare,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Search,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { KNOWLEDGE_CATEGORIES, type KnowledgeCategory } from '../../shared/constants';
import type { WorkspaceSection } from './PrivateWorkspace';

interface QuickTrainModalProps {
  open: boolean;
  initialTab?: 'knowledge' | 'memory' | 'task' | 'jump';
  onClose: () => void;
  onNavigate: (section: WorkspaceSection) => void;
  onDataChanged: () => void;
}

const JUMP_ITEMS: Array<{ id: WorkspaceSection; label: string; desc: string }> = [
  { id: 'dashboard', label: 'Dashboard', desc: 'Command deck, KPIs & sync status' },
  { id: 'chat', label: 'AI Conversation', desc: 'Talk with your private twin' },
  { id: 'knowledge', label: 'Knowledge Base & Sync', desc: 'Entries, documents & LinkedIn/portfolio sync' },
  { id: 'memory', label: 'Memory Layers', desc: 'Permanent, working & episodic memory' },
  { id: 'projects', label: 'Projects & Tasks', desc: 'Track ventures and priorities' },
  { id: 'approvals', label: 'Approval Center', desc: 'Review queued Level 3 actions' },
  { id: 'profile', label: 'Train Twin & Voice', desc: 'Rules, tone, voice & sources' },
  { id: 'history', label: 'History', desc: 'Review past conversations' },
  { id: 'settings', label: 'Integrations', desc: 'Model, WhatsApp & public inquiries' },
];

export function QuickTrainModal({
  open,
  initialTab = 'knowledge',
  onClose,
  onNavigate,
  onDataChanged,
}: QuickTrainModalProps) {
  const [tab, setTab] = useState<'knowledge' | 'memory' | 'task' | 'jump'>(initialTab);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jumpQuery, setJumpQuery] = useState('');

  // Quick knowledge
  const [kCategory, setKCategory] = useState<KnowledgeCategory>(KNOWLEDGE_CATEGORIES[0]);
  const [kTitle, setKTitle] = useState('');
  const [kContent, setKContent] = useState('');
  const [kVis, setKVis] = useState<'public' | 'private'>('public');

  // Quick memory
  const [mLayer, setMLayer] = useState<'permanent' | 'working' | 'episodic'>('working');
  const [mContent, setMContent] = useState('');
  const [mVis, setMVis] = useState<'public' | 'private'>('private');

  // Quick task
  const [tTitle, setTTitle] = useState('');
  const [tPriority, setTPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [tDue, setTDue] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNotice(null);
      setError(null);
      setJumpQuery('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSaveKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kTitle.trim() || !kContent.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          category: kCategory,
          title: kTitle.trim(),
          content: kContent.trim(),
          visibility: kVis,
          source: 'Quick Train capture',
          verified: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to save fact');
      setKTitle('');
      setKContent('');
      setNotice('Saved to Knowledge Base & indexed for retrieval.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mContent.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/memories', {
        method: 'POST',
        body: JSON.stringify({
          layer: mLayer,
          visibility: mVis,
          content: mContent.trim(),
          source: 'Quick Train capture',
          confidence: 100,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to save memory');
      setMContent('');
      setNotice(`Saved to ${mLayer} memory layer.`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: tTitle.trim(),
          priority: tPriority,
          dueDate: tDue || undefined,
          status: 'todo',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to add task');
      setTTitle('');
      setTDue('');
      setNotice('Added to your personal tasks.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const filteredJump = JUMP_ITEMS.filter((item) => {
    const q = jumpQuery.trim().toLowerCase();
    return !q || item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
  });

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Train and Command Palette"
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 pt-14 sm:pt-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="panel-accent-top relative z-10 w-full max-w-xl rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/97 dark:bg-[#0F131C]/97 shadow-[0_32px_90px_-24px_rgba(15,23,42,0.55)] overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white leading-tight">
                    Quick Train &amp; Capture
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Instantly teach your twin or jump anywhere · Esc to close
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close quick train modal"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-4 flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'knowledge' as const, label: 'Add Fact', icon: BookOpen },
                { id: 'memory' as const, label: 'Memory', icon: Brain },
                { id: 'task' as const, label: 'Task', icon: CheckSquare },
                { id: 'jump' as const, label: 'Jump', icon: Search },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setNotice(null);
                      setError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('knowledge');
                }}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sync Sources</span>
              </button>
            </div>

            <div className="p-6 space-y-4">
              {notice && (
                <div role="status" className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </div>
              )}
              {error && (
                <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {tab === 'knowledge' && (
                <form onSubmit={handleSaveKnowledge} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={kCategory}
                      onChange={(e) => setKCategory(e.target.value as KnowledgeCategory)}
                      aria-label="Knowledge category"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    >
                      {KNOWLEDGE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={kVis}
                      onChange={(e) => setKVis(e.target.value as 'public' | 'private')}
                      aria-label="Knowledge visibility"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    >
                      <option value="public">Public (Visitors can ask)</option>
                      <option value="private">Private (Owner only)</option>
                    </select>
                  </div>
                  <input
                    required
                    value={kTitle}
                    onChange={(e) => setKTitle(e.target.value)}
                    placeholder="Fact title (e.g. M.Tech Research Focus)"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                  />
                  <textarea
                    required
                    rows={4}
                    value={kContent}
                    onChange={(e) => setKContent(e.target.value)}
                    placeholder="Write the verified fact or update you want your digital twin to know..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-shine relative overflow-hidden px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving & embedding...' : 'Teach Twin Now'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'memory' && (
                <form onSubmit={handleSaveMemory} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={mLayer}
                      onChange={(e) => setMLayer(e.target.value as 'permanent' | 'working' | 'episodic')}
                      aria-label="Memory layer"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    >
                      <option value="permanent">Permanent memory</option>
                      <option value="working">Working memory</option>
                      <option value="episodic">Episodic memory</option>
                    </select>
                    <select
                      value={mVis}
                      onChange={(e) => setMVis(e.target.value as 'public' | 'private')}
                      aria-label="Memory visibility"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    >
                      <option value="private">Private (Owner only)</option>
                      <option value="public">Public</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={4}
                    value={mContent}
                    onChange={(e) => setMContent(e.target.value)}
                    placeholder="Record a preference, decision, current focus, or note to remember..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-shine relative overflow-hidden px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Memory'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'task' && (
                <form onSubmit={handleSaveTask} className="space-y-3.5">
                  <input
                    required
                    value={tTitle}
                    onChange={(e) => setTTitle(e.target.value)}
                    placeholder="What needs to get done?"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={tPriority}
                      onChange={(e) => setTPriority(e.target.value as 'low' | 'medium' | 'high')}
                      aria-label="Task priority"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    >
                      <option value="low">Low priority</option>
                      <option value="medium">Medium priority</option>
                      <option value="high">High priority</option>
                    </select>
                    <input
                      type="date"
                      value={tDue}
                      onChange={(e) => setTDue(e.target.value)}
                      aria-label="Due date"
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-shine relative overflow-hidden px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Adding...' : 'Add Personal Task'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'jump' && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" aria-hidden="true" />
                    <input
                      autoFocus
                      value={jumpQuery}
                      onChange={(e) => setJumpQuery(e.target.value)}
                      placeholder="Jump to a workspace section..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5">
                    {filteredJump.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.id);
                          onClose();
                        }}
                        className="group w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left rounded-xl hover:bg-blue-50/70 dark:hover:bg-blue-500/15 transition-colors cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 dark:group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
