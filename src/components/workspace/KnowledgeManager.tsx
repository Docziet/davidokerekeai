import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  FileText,
  Search,
  Upload,
  Pencil,
  Check,
  X,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { KNOWLEDGE_CATEGORIES, type KnowledgeCategory } from '../../shared/constants';
import { SyncSourcesPanel } from './SyncSourcesPanel';

interface KnowledgeEntry {
  id: string;
  category: string;
  title: string;
  content: string;
  visibility: 'public' | 'private';
  source: string;
  verified: boolean;
  isOutdated: boolean;
  recordedDate: string;
  hasEmbedding?: boolean;
}

interface IndexedDocument {
  id: string;
  title: string;
  filename: string;
  sizeBytes: number;
  storageProvider: string;
  visibility: 'public' | 'private';
  status: string;
  chunkCount: number;
  createdAt: string;
}

export function KnowledgeManager({
  onChanged,
  initialTab = 'entries',
  initialShowPaste = false,
}: {
  onChanged?: () => void;
  initialTab?: 'entries' | 'documents' | 'sync';
  initialShowPaste?: boolean;
}) {
  const [tab, setTab] = useState<'entries' | 'documents' | 'sync'>(initialTab);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [documents, setDocuments] = useState<IndexedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Inline Edit Entry
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<KnowledgeCategory>(KNOWLEDGE_CATEGORIES[0]);
  const [editSaving, setEditSaving] = useState(false);

  // New Knowledge Form
  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState<KnowledgeCategory>(KNOWLEDGE_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [source, setSource] = useState('Owner manual entry');
  const [saving, setSaving] = useState(false);

  // Document Upload Form
  const [docTitle, setDocTitle] = useState('');
  const [docFilename, setDocFilename] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docVisibility, setDocVisibility] = useState<'public' | 'private'>('private');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [kRes, dRes] = await Promise.all([
        authFetch('/api/private/knowledge'),
        authFetch('/api/private/documents'),
      ]);
      const kJson = await kRes.json();
      const dJson = await dRes.json();
      if (!kRes.ok) throw new Error(kJson.error ?? 'Failed to load knowledge');
      setEntries(kJson.entries ?? []);
      setDocuments(dJson.documents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load knowledge base.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/private/knowledge', {
        method: 'POST',
        body: JSON.stringify({ category, title, content, visibility, source, verified: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to save entry');
      setTitle('');
      setContent('');
      setShowAdd(false);
      await loadAll();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (entry: KnowledgeEntry) => {
    setEditingId(entry.id);
    setEditTitle(entry.title);
    setEditContent(entry.content);
    setEditCategory(
      KNOWLEDGE_CATEGORIES.includes(entry.category as KnowledgeCategory)
        ? (entry.category as KnowledgeCategory)
        : KNOWLEDGE_CATEGORIES[0]
    );
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    setEditSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/private/knowledge/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          content: editContent.trim(),
          category: editCategory,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Update failed');
      setEditingId(null);
      await loadAll();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save edits.');
    } finally {
      setEditSaving(false);
    }
  };

  const toggleVisibility = async (entry: KnowledgeEntry) => {
    const next = entry.visibility === 'public' ? 'private' : 'public';
    try {
      const res = await authFetch(`/api/private/knowledge/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ visibility: next }),
      });
      if (!res.ok) throw new Error('Update failed');
      await loadAll();
      onChanged?.();
    } catch {
      setError('Could not update visibility.');
    }
  };

  const toggleOutdated = async (entry: KnowledgeEntry) => {
    try {
      await authFetch(`/api/private/knowledge/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isOutdated: !entry.isOutdated }),
      });
      await loadAll();
    } catch {
      setError('Could not update outdated status.');
    }
  };

  const deleteEntry = async (id: string) => {
    try {
      await authFetch(`/api/private/knowledge/${id}`, { method: 'DELETE' });
      await loadAll();
      onChanged?.();
    } catch {
      setError('Delete failed.');
    }
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setDocFilename(file.name);
    if (!docTitle) setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
    setDocContent(text.slice(0, 49000));
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || docContent.trim().length < 20) {
      setError('Please provide a title and at least 20 characters of document text.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const res = await authFetch('/api/private/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle.trim(),
          filename: docFilename.trim() || `${docTitle.trim().toLowerCase().replace(/\s+/g, '-')}.txt`,
          content: docContent.trim(),
          visibility: docVisibility,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Document indexing failed');
      setDocTitle('');
      setDocFilename('');
      setDocContent('');
      await loadAll();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      await authFetch(`/api/private/documents/${id}`, { method: 'DELETE' });
      await loadAll();
      onChanged?.();
    } catch {
      setError('Could not delete document.');
    }
  };

  const filtered = entries.filter((entry) => {
    const matchVis = visibilityFilter === 'all' || entry.visibility === visibilityFilter;
    const matchCat = categoryFilter === 'all' || entry.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      entry.title.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q) ||
      entry.content.toLowerCase().includes(q);
    return matchVis && matchCat && matchQ;
  });

  const publicCount = entries.filter((e) => e.visibility === 'public').length;
  const privateCount = entries.filter((e) => e.visibility === 'private').length;
  const outdatedCount = entries.filter((e) => e.isOutdated).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_10px_24px_-10px_rgba(29,78,216,0.7)] shrink-0">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Knowledge Base &amp; Sync
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {entries.length} entries ({publicCount} public · {privateCount} private
              {outdatedCount > 0 ? ` · ${outdatedCount} outdated` : ''}) · {documents.length} documents
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800/80 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('entries')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                tab === 'entries'
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Entries ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('documents')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                tab === 'documents'
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Docs ({documents.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('sync')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                tab === 'sync'
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Sync Sources</span>
            </button>
          </div>
          {tab === 'entries' && (
            <button
              type="button"
              onClick={() => setShowAdd((s) => !s)}
              className="btn-shine relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Entry</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60">
          {error}
        </div>
      )}

      {tab === 'sync' ? (
        <SyncSourcesPanel
          initialShowPaste={initialShowPaste}
          onKnowledgeUpdated={() => {
            void loadAll();
            onChanged?.();
          }}
        />
      ) : tab === 'entries' ? (
        <>
          {showAdd && (
            <form
              onSubmit={handleCreateEntry}
              className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] space-y-4"
            >
              <h3 className="font-display text-sm font-bold">New Knowledge Entry</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="kb-category" className="block text-xs font-medium mb-1">
                    Category
                  </label>
                  <select
                    id="kb-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  >
                    {KNOWLEDGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="kb-vis" className="block text-xs font-medium mb-1">
                    Access Scope
                  </label>
                  <select
                    id="kb-vis"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  >
                    <option value="private">Private (Owner only)</option>
                    <option value="public">Public (Representative can share)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="kb-title" className="block text-xs font-medium mb-1">
                    Title
                  </label>
                  <input
                    id="kb-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="kb-source" className="block text-xs font-medium mb-1">
                    Source
                  </label>
                  <input
                    id="kb-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="kb-content" className="block text-xs font-medium mb-1">
                  Verified Content
                </label>
                <textarea
                  id="kb-content"
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving & embedding...' : 'Save Entry'}
                </button>
              </div>
            </form>
          )}

          {/* Filter, Category & Search */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" aria-hidden="true" />
              <label htmlFor="kb-search" className="sr-only">
                Search knowledge base
              </label>
              <input
                id="kb-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, category, or content..."
                className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F131C]/92 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
              />
            </div>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F131C]/92 max-w-full md:max-w-[210px]"
            >
              <option value="all">All 14 categories</option>
              {KNOWLEDGE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl self-start">
              {(['all', 'public', 'private'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibilityFilter(v)}
                  className={`px-3 py-1.5 text-xs font-semibold capitalize rounded-lg cursor-pointer ${
                    visibilityFilter === v
                      ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-28 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-[#0F131C]/70 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
              <BookOpen className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching knowledge entries found.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing filters, adding an entry, or syncing from LinkedIn/Portfolio.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((entry) => {
                const isEditing = editingId === entry.id;
                return (
                  <article
                    key={entry.id}
                    className="p-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            aria-label="Edit entry title"
                            className="px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                          />
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as KnowledgeCategory)}
                            aria-label="Edit entry category"
                            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                          >
                            {KNOWLEDGE_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          rows={4}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          aria-label="Edit entry content"
                          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            disabled={editSaving}
                            onClick={() => void saveEdit(entry.id)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{editSaving ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                            <span className="font-medium text-blue-700 dark:text-sky-400">
                              {entry.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                entry.visibility === 'public'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-amber-700 dark:text-amber-400 font-semibold'
                              }
                            >
                              {entry.visibility}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.recordedDate}</span>
                            {entry.isOutdated && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-red-600 dark:text-red-400 font-semibold">
                                  Outdated
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {entry.title}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {entry.content}
                          </p>
                          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                            Source: {entry.source}{' '}
                            {entry.hasEmbedding ? '· Vector indexed' : '· Ready for indexing'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Edit ${entry.title}`}
                            onClick={() => startEdit(entry)}
                            className="p-2 text-slate-400 hover:text-blue-700 dark:hover:text-sky-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleVisibility(entry)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Make {entry.visibility === 'public' ? 'private' : 'public'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleOutdated(entry)}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {entry.isOutdated ? 'Current' : 'Outdated'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${entry.title}`}
                            onClick={() => void deleteEntry(entry.id)}
                            className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleUploadDocument}
            className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-bold">Ingest &amp; Chunk Text Document</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Splits CV, READMEs, or architecture notes into overlapping searchable chunks.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] hover:border-blue-300 dark:hover:border-blue-500/60 cursor-pointer shrink-0 self-start">
                <Upload className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                <span>Load .txt / .md</span>
                <input
                  type="file"
                  accept=".txt,.md,.json,.csv"
                  className="hidden"
                  onChange={(e) => void handleFilePick(e.target.files?.[0])}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="doc-title" className="block text-xs font-medium mb-1">
                  Document Title
                </label>
                <input
                  id="doc-title"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                />
              </div>
              <div>
                <label htmlFor="doc-vis" className="block text-xs font-medium mb-1">
                  Visibility Scope
                </label>
                <select
                  id="doc-vis"
                  value={docVisibility}
                  onChange={(e) => setDocVisibility(e.target.value as 'public' | 'private')}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                >
                  <option value="private">Private (Owner only)</option>
                  <option value="public">Public</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="doc-content" className="block text-xs font-medium mb-1">
                Document Text
              </label>
              <textarea
                id="doc-content"
                rows={5}
                required
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste README notes, CV text, project architecture docs, or meeting notes..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {uploading ? 'Chunking & embedding...' : 'Index Document'}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {documents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No documents indexed yet.
                </p>
              </div>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {doc.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {doc.filename} · {doc.chunkCount} chunks · {doc.visibility} · {doc.status}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${doc.title}`}
                    onClick={() => void deleteDocument(doc.id)}
                    className="p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
