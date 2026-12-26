import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw,
  Plus,
  Trash2,
  Globe,
  Github,
  Linkedin,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Clock,
  ClipboardPaste,
  ExternalLink,
  Check,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { KNOWLEDGE_CATEGORIES, type KnowledgeCategory } from '../../shared/constants';
import { SpotlightCard } from '../ui/SpotlightCard';

export type SyncSourceKind = 'portfolio' | 'github' | 'linkedin' | 'website';
export type SyncCadence = 'manual' | 'weekly' | 'monthly';

export interface SyncSourceItem {
  id: string;
  label: string;
  kind: SyncSourceKind;
  url: string;
  cadence: SyncCadence;
  defaultVisibility: 'public' | 'private';
  enabled: boolean;
  lastCheckedAt?: string | null;
  lastSyncedAt?: string | null;
  lastStatus?: 'ok' | 'requires_paste' | 'error' | null;
  lastNote?: string | null;
  isDue?: boolean;
}

interface SyncDraftItem {
  id: string;
  sourceId?: string;
  sourceLabel: string;
  sourceUrl: string;
  category: KnowledgeCategory;
  title: string;
  content: string;
  visibility: 'public' | 'private';
  tags: string[];
  selected: boolean;
}

interface SyncRunNote {
  sourceId?: string;
  sourceLabel: string;
  ok: boolean;
  requiresPaste?: boolean;
  draftCount: number;
  note: string;
}

const SOURCE_META: Record<SyncSourceKind, { icon: typeof Globe; tint: string; label: string }> = {
  linkedin: {
    icon: Linkedin,
    tint: 'from-[#0A66C2] to-[#0EA5E9]',
    label: 'LinkedIn',
  },
  github: {
    icon: Github,
    tint: 'from-slate-800 to-slate-600 dark:from-slate-600 dark:to-slate-500',
    label: 'GitHub',
  },
  portfolio: {
    icon: Briefcase,
    tint: 'from-[#1D4ED8] to-[#0EA5E9]',
    label: 'Portfolio',
  },
  website: {
    icon: Globe,
    tint: 'from-amber-500 to-orange-500',
    label: 'Website',
  },
};

function formatRelative(iso?: string | null): string {
  if (!iso) return 'Never synced';
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms) || ms < 0) return 'Recently';
  const mins = Math.floor(ms / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function SyncSourcesPanel({
  onKnowledgeUpdated,
  initialShowPaste = false,
  compact = false,
}: {
  onKnowledgeUpdated?: () => void;
  initialShowPaste?: boolean;
  compact?: boolean;
}) {
  const [sources, setSources] = useState<SyncSourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runNotes, setRunNotes] = useState<SyncRunNote[]>([]);
  const [drafts, setDrafts] = useState<SyncDraftItem[]>([]);

  // Add source form
  const [showAddSource, setShowAddSource] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<SyncSourceKind>('portfolio');
  const [newUrl, setNewUrl] = useState('');
  const [newCadence, setNewCadence] = useState<SyncCadence>('weekly');
  const [newVis, setNewVis] = useState<'public' | 'private'>('public');

  // Paste LinkedIn / CV / Notes extractor
  const [showPaste, setShowPaste] = useState(initialShowPaste);
  const [pasteSourceId, setPasteSourceId] = useState<string>('');
  const [pasteLabel, setPasteLabel] = useState('LinkedIn Profile Update');
  const [pasteText, setPasteText] = useState('');
  const [pasteVis, setPasteVis] = useState<'public' | 'private'>('public');
  const [extractingPaste, setExtractingPaste] = useState(false);

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/private/sync/sources');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to load sync sources');
      setSources(json.sources ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sync sources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/sync/sources', {
        method: 'POST',
        body: JSON.stringify({
          label: newLabel.trim(),
          kind: newKind,
          url: newUrl.trim(),
          cadence: newCadence,
          defaultVisibility: newVis,
          enabled: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not add source');
      setNewLabel('');
      setNewUrl('');
      setShowAddSource(false);
      setNotice('Sync source added. Click "Check Now" anytime to pull updates.');
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add source.');
    }
  };

  const handleUpdateCadence = async (source: SyncSourceItem, cadence: SyncCadence) => {
    try {
      const res = await authFetch(`/api/private/sync/sources/${source.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ cadence }),
      });
      if (!res.ok) throw new Error('Update failed');
      await loadSources();
    } catch {
      setError('Could not update sync schedule.');
    }
  };

  const handleDeleteSource = async (id: string) => {
    try {
      await authFetch(`/api/private/sync/sources/${id}`, { method: 'DELETE' });
      await loadSources();
    } catch {
      setError('Could not remove sync source.');
    }
  };

  const runSync = async (sourceId?: string) => {
    setError(null);
    setNotice(null);
    if (sourceId) setSyncingId(sourceId);
    else setSyncingAll(true);

    try {
      const res = await authFetch('/api/private/sync/run', {
        method: 'POST',
        body: JSON.stringify(sourceId ? { sourceId } : {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Sync failed');

      const incomingDrafts = (json.drafts ?? []).map((d: Omit<SyncDraftItem, 'selected'>) => ({
        ...d,
        selected: true,
      }));
      setRunNotes(json.results ?? []);
      if (incomingDrafts.length > 0) {
        setDrafts((prev) => [...incomingDrafts, ...prev]);
        setNotice(`Found ${incomingDrafts.length} reviewable knowledge update${incomingDrafts.length === 1 ? '' : 's'}. Review and save below.`);
      } else {
        const needsPaste = (json.results ?? []).some((r: SyncRunNote) => r.requiresPaste);
        if (needsPaste) {
          setShowPaste(true);
          setNotice('LinkedIn or JS-only pages can be pasted directly below so Gemini extracts clean verified facts for you.');
        } else {
          setNotice('Checked sources — no new drafts extracted this run.');
        }
      }
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync sources.');
    } finally {
      setSyncingId(null);
      setSyncingAll(false);
    }
  };

  const handleExtractPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteText.trim().length < 20) {
      setError('Please paste at least 20 characters of LinkedIn, CV, or portfolio text.');
      return;
    }
    setExtractingPaste(true);
    setError(null);
    setNotice(null);
    try {
      const matchedSource = sources.find((s) => s.id === pasteSourceId);
      const res = await authFetch('/api/private/sync/run', {
        method: 'POST',
        body: JSON.stringify({
          sourceId: matchedSource?.id,
          label: pasteLabel.trim() || matchedSource?.label || 'LinkedIn / Pasted Update',
          url: matchedSource?.url || 'Owner pasted update',
          defaultVisibility: pasteVis,
          pastedText: pasteText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Extraction failed');

      const incoming = (json.drafts ?? []).map((d: Omit<SyncDraftItem, 'selected'>) => ({
        ...d,
        selected: true,
      }));
      setDrafts((prev) => [...incoming, ...prev]);
      setPasteText('');
      setNotice(`Extracted ${incoming.length} structured draft${incoming.length === 1 ? '' : 's'} — uncheck anything you don’t want before saving.`);
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract facts from pasted text.');
    } finally {
      setExtractingPaste(false);
    }
  };

  const commitSelectedDrafts = async () => {
    const selected = drafts.filter((d) => d.selected);
    if (selected.length === 0) return;
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/private/sync/commit', {
        method: 'POST',
        body: JSON.stringify({
          drafts: selected.map((d) => ({
            sourceId: d.sourceId,
            category: d.category,
            title: d.title.trim(),
            content: d.content.trim(),
            visibility: d.visibility,
            source: d.sourceUrl && d.sourceUrl.startsWith('http')
              ? `${d.sourceLabel} (${d.sourceUrl})`
              : d.sourceLabel,
            tags: d.tags,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not save drafts');
      setDrafts((prev) => prev.filter((d) => !d.selected));
      setNotice(`Saved ${json.createdCount} verified knowledge ${json.createdCount === 1 ? 'entry' : 'entries'} with vector embeddings!`);
      await loadSources();
      onKnowledgeUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit synced entries.');
    } finally {
      setCommitting(false);
    }
  };

  const selectedCount = drafts.filter((d) => d.selected).length;
  const dueCount = sources.filter((s) => s.isDue).length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <SpotlightCard
        hoverLift={false}
        spotlightColor="rgba(14, 165, 233, 0.14)"
        className="panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-gradient-to-br from-white via-blue-50/35 to-amber-50/25 dark:from-[#121826] dark:via-[#0F131C] dark:to-blue-950/25 p-5 sm:p-6 shadow-[0_16px_40px_-28px_rgba(29,78,216,0.25)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/25 text-[11px] font-semibold text-blue-800 dark:text-sky-300 mb-2">
              <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
              <span>Periodic Knowledge Sync</span>
            </div>
            <h3 className={`font-display font-bold text-slate-900 dark:text-white ${compact ? 'text-base' : 'text-lg'}`}>
              Keep your twin updated from LinkedIn, Portfolio &amp; GitHub
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Review updates from your connected links on a weekly or monthly schedule, or paste fresh LinkedIn / CV text. Nothing is saved until you approve it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              <span>Paste LinkedIn / Notes</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddSource((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Source</span>
            </button>
            <button
              type="button"
              disabled={syncingAll || sources.length === 0}
              onClick={() => void runSync()}
              className="btn-shine relative overflow-hidden inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{syncingAll ? 'Checking sources...' : dueCount > 0 ? `Sync Due (${dueCount})` : 'Check All Sources'}</span>
            </button>
          </div>
        </div>
      </SpotlightCard>

      {notice && (
        <div role="status" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50/95 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Paste LinkedIn / CV / Notes AI Extractor */}
      <AnimatePresence>
        {showPaste && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleExtractPaste}
            className="panel-accent-top rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-white/95 dark:bg-[#0F131C]/95 p-5 sm:p-6 space-y-4 shadow-[0_14px_36px_-26px_rgba(245,158,11,0.22)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardPaste className="w-4 h-4 text-amber-500" aria-hidden="true" />
                  <span>Import from LinkedIn, CV, or Notes</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Copy your LinkedIn About, Experience, Certifications, or new project notes here. Your twin will organize them into clean, factual drafts to approve.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaste(false)}
                className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="paste-source-select" className="block text-xs font-medium mb-1">
                  Link to Source (Optional)
                </label>
                <select
                  id="paste-source-select"
                  value={pasteSourceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPasteSourceId(id);
                    const found = sources.find((s) => s.id === id);
                    if (found) {
                      setPasteLabel(found.label);
                      setPasteVis(found.defaultVisibility);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="">General pasted note</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="paste-label" className="block text-xs font-medium mb-1">
                  Source Label
                </label>
                <input
                  id="paste-label"
                  value={pasteLabel}
                  onChange={(e) => setPasteLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                />
              </div>
              <div>
                <label htmlFor="paste-vis" className="block text-xs font-medium mb-1">
                  Default Scope
                </label>
                <select
                  id="paste-vis"
                  value={pasteVis}
                  onChange={(e) => setPasteVis(e.target.value as 'public' | 'private')}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="public">Public (Visitor twin can share)</option>
                  <option value="private">Private (Owner only)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="paste-text" className="block text-xs font-medium mb-1">
                Pasted Text
              </label>
              <textarea
                id="paste-text"
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste your LinkedIn About section, new job role, M.Tech research update, or project milestone notes..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={extractingPaste || pasteText.trim().length < 20}
                className="btn-shine relative overflow-hidden inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 ${extractingPaste ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{extractingPaste ? 'Extracting structured facts...' : 'Extract Verified Facts'}</span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Add Source Form */}
      <AnimatePresence>
        {showAddSource && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleAddSource}
            className="panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/95 p-5 sm:p-6 space-y-4"
          >
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Add a New Sync Source
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="sync-label" className="block text-xs font-medium mb-1">
                  Label
                </label>
                <input
                  id="sync-label"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g. Personal Blog"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                />
              </div>
              <div>
                <label htmlFor="sync-kind" className="block text-xs font-medium mb-1">
                  Type
                </label>
                <select
                  id="sync-kind"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as SyncSourceKind)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="portfolio">Portfolio Site</option>
                  <option value="github">GitHub Profile / Repo</option>
                  <option value="linkedin">LinkedIn (Paste-assisted)</option>
                  <option value="website">Other Public Website</option>
                </select>
              </div>
              <div>
                <label htmlFor="sync-cadence" className="block text-xs font-medium mb-1">
                  Check Schedule
                </label>
                <select
                  id="sync-cadence"
                  value={newCadence}
                  onChange={(e) => setNewCadence(e.target.value as SyncCadence)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="manual">Manual only</option>
                </select>
              </div>
              <div>
                <label htmlFor="sync-vis" className="block text-xs font-medium mb-1">
                  Default Scope
                </label>
                <select
                  id="sync-vis"
                  value={newVis}
                  onChange={(e) => setNewVis(e.target.value as 'public' | 'private')}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="sync-url" className="block text-xs font-medium mb-1">
                Public HTTPS URL
              </label>
              <input
                id="sync-url"
                type="url"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://github.com/Docziet/..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddSource(false)}
                className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl cursor-pointer"
              >
                Save Source
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Run Notes Summary */}
      {runNotes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {runNotes.map((r, idx) => (
            <div
              key={`${r.sourceLabel}-${idx}`}
              className={`p-3.5 rounded-xl border text-xs ${
                r.ok
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/25 text-amber-800 dark:text-amber-200'
              }`}
            >
              <p className="font-semibold">{r.sourceLabel}</p>
              <p className="mt-1 opacity-90">{r.note}</p>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Draft Review Queue */}
      {drafts.length > 0 && (
        <section className="panel-accent-top rounded-2xl border border-blue-200/80 dark:border-blue-500/35 bg-white/95 dark:bg-[#0F131C]/95 p-5 sm:p-6 space-y-4 shadow-[0_18px_46px_-26px_rgba(29,78,216,0.35)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Review Proposed Knowledge Updates ({drafts.length})
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit, switch category/visibility, or uncheck items before adding them to your twin’s permanent knowledge base.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDrafts([])}
                className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Discard All
              </button>
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={() => void commitSelectedDrafts()}
                className="btn-shine relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{committing ? 'Saving & embedding...' : `Save ${selectedCount} Selected`}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {drafts.map((d) => (
              <div
                key={d.id}
                className={`p-4 rounded-xl border transition-colors ${
                  d.selected
                    ? 'border-blue-300/80 dark:border-blue-500/40 bg-blue-50/35 dark:bg-blue-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0B0F17]/40 opacity-65'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={d.selected}
                    aria-label={`Select draft ${d.title}`}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((item) =>
                          item.id === d.id ? { ...item, selected: e.target.checked } : item
                        )
                      )
                    }
                    className="mt-1.5 w-4 h-4 accent-[#1D4ED8] cursor-pointer shrink-0"
                  />
                  <div className="flex-1 space-y-2.5 min-w-0">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        value={d.title}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((item) =>
                              item.id === d.id ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        aria-label="Draft title"
                        className="md:col-span-1 px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141A26]"
                      />
                      <select
                        value={d.category}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((item) =>
                              item.id === d.id
                                ? { ...item, category: e.target.value as KnowledgeCategory }
                                : item
                            )
                          )
                        }
                        aria-label="Draft category"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141A26]"
                      >
                        {KNOWLEDGE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        value={d.visibility}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((item) =>
                              item.id === d.id
                                ? { ...item, visibility: e.target.value as 'public' | 'private' }
                                : item
                            )
                          )
                        }
                        aria-label="Draft visibility"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141A26]"
                      >
                        <option value="public">Public scope</option>
                        <option value="private">Private scope</option>
                      </select>
                    </div>
                    <textarea
                      rows={3}
                      value={d.content}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((item) =>
                            item.id === d.id ? { ...item, content: e.target.value } : item
                          )
                        )
                      }
                      aria-label="Draft content"
                      className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141A26]"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Source: {d.sourceLabel}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Connected Sources Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-[#0F131C]/70 animate-pulse" />
          ))}
        </div>
      ) : sources.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
          <Globe className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No sync sources configured yet.</p>
          <p className="text-xs text-slate-500 mt-1">Add your portfolio URL, GitHub profile, or LinkedIn link above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sources.map((src) => {
            const meta = SOURCE_META[src.kind] ?? SOURCE_META.website;
            const Icon = meta.icon;
            const isBusy = syncingId === src.id;
            return (
              <div
                key={src.id}
                className="panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-5 flex flex-col justify-between gap-4 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.22)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-10 h-10 rounded-xl bg-gradient-to-br ${meta.tint} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                        <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {src.label}
                        </p>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-sky-400 hover:underline max-w-full truncate"
                        >
                          <span className="truncate">{src.url.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${src.label}`}
                      onClick={() => void handleDeleteSource(src.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>{formatRelative(src.lastSyncedAt || src.lastCheckedAt)}</span>
                    </span>
                    {src.isDue ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 font-semibold">
                        Due for review
                      </span>
                    ) : src.kind === 'linkedin' ? (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300 font-medium">
                        Paste-assisted
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 font-medium">
                        Up to date
                      </span>
                    )}
                  </div>

                  {src.lastNote && (
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
                      {src.lastNote}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <select
                    aria-label={`Sync cadence for ${src.label}`}
                    value={src.cadence}
                    onChange={(e) => void handleUpdateCadence(src, e.target.value as SyncCadence)}
                    className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="manual">Manual</option>
                  </select>

                  {src.kind === 'linkedin' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPasteSourceId(src.id);
                        setPasteLabel(src.label);
                        setPasteVis(src.defaultVisibility);
                        setShowPaste(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-lg transition-colors cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Paste Update</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runSync(src.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>{isBusy ? 'Checking...' : 'Check Now'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
