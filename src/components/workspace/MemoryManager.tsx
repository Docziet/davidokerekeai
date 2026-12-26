import { useEffect, useState } from 'react';
import { Plus, Trash2, AlertTriangle, Brain, Search, Pencil, Check, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';

interface MemoryRow {
  id: string;
  layer: 'permanent' | 'working' | 'episodic';
  visibility: 'public' | 'private';
  content: string;
  source: string;
  confidence: number;
  isConflict: boolean;
  conflictNote?: string;
  updatedAt: string;
}

export function MemoryManager({ onChanged }: { onChanged?: () => void }) {
  const [memories, setMemories] = useState<MemoryRow[]>([]);
  const [layerFilter, setLayerFilter] = useState<'all' | 'permanent' | 'working' | 'episodic' | 'conflicts'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [layer, setLayer] = useState<'permanent' | 'working' | 'episodic'>('permanent');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [content, setContent] = useState('');
  const [source, setSource] = useState('Manual entry');
  const [confidence, setConfidence] = useState(100);
  const [saving, setSaving] = useState(false);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLayer, setEditLayer] = useState<MemoryRow['layer']>('permanent');
  const [editVisibility, setEditVisibility] = useState<MemoryRow['visibility']>('private');
  const [editContent, setEditContent] = useState('');
  const [editConfidence, setEditConfidence] = useState(100);
  const [editSaving, setEditSaving] = useState(false);

  const loadMemories = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/private/memories');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to load memories');
      setMemories(json.memories ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load memories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMemories();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/private/memories', {
        method: 'POST',
        body: JSON.stringify({ layer, visibility, content, source, confidence }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Save failed');
      setContent('');
      setConfidence(100);
      setShowAdd(false);
      await loadMemories();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (row: MemoryRow) => {
    setEditingId(row.id);
    setEditLayer(row.layer);
    setEditVisibility(row.visibility);
    setEditContent(row.content);
    setEditConfidence(row.confidence);
  };

  const saveEdit = async (id: string) => {
    if (!editContent.trim()) return;
    setEditSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/private/memories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          layer: editLayer,
          visibility: editVisibility,
          content: editContent.trim(),
          confidence: editConfidence,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Update failed');
      setEditingId(null);
      await loadMemories();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setEditSaving(false);
    }
  };

  const toggleConflict = async (row: MemoryRow) => {
    await authFetch(`/api/private/memories/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isConflict: !row.isConflict }),
    });
    await loadMemories();
  };

  const remove = async (id: string) => {
    await authFetch(`/api/private/memories/${id}`, { method: 'DELETE' });
    await loadMemories();
    onChanged?.();
  };

  const counts = {
    all: memories.length,
    permanent: memories.filter((m) => m.layer === 'permanent').length,
    working: memories.filter((m) => m.layer === 'working').length,
    episodic: memories.filter((m) => m.layer === 'episodic').length,
    conflicts: memories.filter((m) => m.isConflict).length,
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visible = memories.filter((m) => {
    const matchLayer =
      layerFilter === 'all'
        ? true
        : layerFilter === 'conflicts'
          ? m.isConflict
          : m.layer === layerFilter;
    const matchSearch =
      !normalizedQuery ||
      m.content.toLowerCase().includes(normalizedQuery) ||
      m.source.toLowerCase().includes(normalizedQuery);
    return matchLayer && matchSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white flex items-center justify-center shadow-[0_10px_24px_-10px_rgba(14,165,233,0.7)] shrink-0">
            <Brain className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Three-Layer Memory
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Inspect, edit, tune confidence, flag conflicts, and organize permanent, working, and episodic memories.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="btn-shine relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer self-start"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Memory</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleSave}
          className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="mem-layer" className="block text-xs font-medium mb-1">
                Memory Layer
              </label>
              <select
                id="mem-layer"
                value={layer}
                onChange={(e) => setLayer(e.target.value as MemoryRow['layer'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              >
                <option value="permanent">Permanent</option>
                <option value="working">Working</option>
                <option value="episodic">Episodic</option>
              </select>
            </div>
            <div>
              <label htmlFor="mem-vis" className="block text-xs font-medium mb-1">
                Scope
              </label>
              <select
                id="mem-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              >
                <option value="private">Private</option>
                <option value="public">Public (Permanent only)</option>
              </select>
            </div>
            <div>
              <label htmlFor="mem-source" className="block text-xs font-medium mb-1">
                Source
              </label>
              <input
                id="mem-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor="mem-content" className="block text-xs font-medium mb-1">
                Memory Statement
              </label>
              <textarea
                id="mem-content"
                rows={3}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="mem-confidence" className="flex items-center justify-between text-xs font-medium mb-2">
                <span>Confidence Level</span>
                <span className="font-mono-nums text-[#1D4ED8] dark:text-sky-400">{confidence}%</span>
              </label>
              <input
                id="mem-confidence"
                type="range"
                min={20}
                max={100}
                step={5}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-full accent-[#1D4ED8] cursor-pointer"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Use 90–100% for verified durable facts; lower for tentative context.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Memory'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
          {(['all', 'permanent', 'working', 'episodic', 'conflicts'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLayerFilter(l)}
              className={`px-3 py-1.5 text-xs font-medium capitalize rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                layerFilter === l
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{l}</span>
              <span className={`font-mono-nums text-[10px] ${l === 'conflicts' && counts.conflicts > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'opacity-70'}`}>
                {counts[l]}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search memories or source..."
            aria-label="Search memories"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F131C]/90 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 py-8">Loading memories...</p>
      ) : visible.length === 0 ? (
        <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#0F131C]/50 text-center">
          <Brain className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2.5" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No matching memories found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {searchQuery ? 'Try clearing your search filter.' : 'Add a memory statement so your twin keeps durable context.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((row) => {
            const isEditing = editingId === row.id;
            return (
              <article
                key={row.id}
                className="p-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        aria-label="Edit memory layer"
                        value={editLayer}
                        onChange={(e) => setEditLayer(e.target.value as MemoryRow['layer'])}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                      >
                        <option value="permanent">Permanent</option>
                        <option value="working">Working</option>
                        <option value="episodic">Episodic</option>
                      </select>
                      <select
                        aria-label="Edit memory visibility"
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as MemoryRow['visibility'])}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                      >
                        <option value="private">Private</option>
                        <option value="public">Public</option>
                      </select>
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]">
                        <span className="text-[11px] text-slate-500 shrink-0">Confidence</span>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          step={5}
                          aria-label="Edit confidence"
                          value={editConfidence}
                          onChange={(e) => setEditConfidence(Number(e.target.value))}
                          className="flex-1 accent-[#1D4ED8] cursor-pointer"
                        />
                        <span className="font-mono-nums text-[11px] font-semibold w-9 text-right">{editConfidence}%</span>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        disabled={editSaving || !editContent.trim()}
                        onClick={() => void saveEdit(row.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{editSaving ? 'Saving...' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2">
                        <span className="capitalize font-semibold text-[#1D4ED8] dark:text-sky-400">
                          {row.layer}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{row.visibility}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Confidence {row.confidence}%</span>
                        <span aria-hidden="true">·</span>
                        <span>{row.source}</span>
                        {row.isConflict && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              Conflict flagged
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {row.content}
                      </p>
                      <div className="mt-3 h-1 w-32 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" title={`Confidence ${row.confidence}%`}>
                        <div
                          className={`h-full rounded-full ${
                            row.isConflict
                              ? 'bg-amber-500'
                              : row.confidence >= 80
                                ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9]'
                                : 'bg-sky-400'
                          }`}
                          style={{ width: `${Math.max(10, Math.min(100, row.confidence))}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Edit memory"
                        onClick={() => startEdit(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleConflict(row)}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {row.isConflict ? 'Clear flag' : 'Flag conflict'}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete memory"
                        onClick={() => void remove(row.id)}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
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
    </div>
  );
}
