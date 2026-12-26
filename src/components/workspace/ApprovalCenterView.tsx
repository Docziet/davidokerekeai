import { useEffect, useState } from 'react';
import { Check, X, ShieldCheck, Plus } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { PERMISSION_LEVEL_LABELS, type PermissionLevel } from '../../shared/constants';

interface ActionRequestRow {
  id: string;
  actionType: string;
  permissionLevel: PermissionLevel;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  status: string;
  decisionNote?: string;
  executionResult?: Record<string, unknown>;
  createdAt: string;
}

interface ActionLogRow {
  id: string;
  actorEmail: string;
  actorRole: string;
  environment: string;
  action: string;
  resourceType: string;
  outcome: string;
  createdAt: string;
}

interface PermissionRow {
  id: string;
  scopeKey: string;
  environment: string;
  level: PermissionLevel;
  description: string;
  enabled: boolean;
}

export function ApprovalCenterView({ onChanged }: { onChanged?: () => void }) {
  const [requests, setRequests] = useState<ActionRequestRow[]>([]);
  const [logs, setLogs] = useState<ActionLogRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showPropose, setShowPropose] = useState(false);

  const [newType, setNewType] = useState<'create_task' | 'draft_email' | 'save_memory' | 'schedule_event'>('create_task');
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/private/actions');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to load approvals');
      setRequests(json.actionRequests ?? []);
      setLogs(json.actionLogs ?? []);
      setPermissions(json.permissions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load approval queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/private/actions/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Decision failed');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    } finally {
      setBusyId(null);
    }
  };

  const proposeAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSummary.trim()) return;
    setError(null);
    const res = await authFetch('/api/private/actions', {
      method: 'POST',
      body: JSON.stringify({
        actionType: newType,
        title: newTitle.trim(),
        summary: newSummary.trim(),
        payload:
          newType === 'create_task'
            ? { title: newTitle.trim(), description: newSummary.trim(), priority: 'medium' }
            : { content: newSummary.trim(), layer: 'episodic', visibility: 'private' },
      }),
    });
    if (!res.ok) {
      setError('Could not queue action proposal.');
      return;
    }
    setNewTitle('');
    setNewSummary('');
    setShowPropose(false);
    await load();
    onChanged?.();
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const history = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Approval Center
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Explicit Level 3 owner confirmation before executing record mutations or external actions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPropose((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer self-start"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Propose Action</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showPropose && (
        <form
          onSubmit={proposeAction}
          className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-type" className="block text-xs font-medium mb-1">
                Action Type
              </label>
              <select
                id="act-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              >
                <option value="create_task">Create Task (Executes on approval)</option>
                <option value="save_memory">Save Memory (Executes on approval)</option>
                <option value="draft_email">Draft Email (Level 2 prepare)</option>
                <option value="schedule_event">Schedule Event (Recorded draft)</option>
              </select>
            </div>
            <div>
              <label htmlFor="act-title" className="block text-xs font-medium mb-1">
                Action Title
              </label>
              <input
                id="act-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="act-summary" className="block text-xs font-medium mb-1">
              Details / Rationale
            </label>
            <textarea
              id="act-summary"
              rows={3}
              required
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPropose(false)}
              className="px-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer"
            >
              Queue for Approval
            </button>
          </div>
        </form>
      )}

      {/* Pending Queue */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Waiting for Decision ({pending.length})
        </h3>
        {loading ? (
          <p className="text-sm text-slate-500 py-4">Loading queue...</p>
        ) : pending.length === 0 ? (
          <div className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors text-sm text-slate-500">
            No pending actions require your approval right now.
          </div>
        ) : (
          pending.map((req) => (
            <article
              key={req.id}
              className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mb-1">
                    {PERMISSION_LEVEL_LABELS[req.permissionLevel] ?? req.permissionLevel} · {req.actionType}
                  </p>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {req.title}
                  </h4>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    {req.summary}
                  </p>
                  <pre className="mt-3 p-3 rounded-lg bg-slate-100/90 dark:bg-[#0B0F17] text-xs font-mono overflow-x-auto text-slate-700 dark:text-slate-300">
                    {JSON.stringify(req.payload, null, 2)}
                  </pre>
                </div>

                <div className="flex sm:flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void decide(req.id, 'approve')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void decide(req.id, 'reject')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Permission Matrix */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Active Permission Scopes
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {permissions.map((perm) => (
            <div
              key={perm.id}
              className="p-4 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors"
            >
              <p className="text-xs font-mono text-[#1D4ED8] dark:text-sky-400">
                {perm.environment} · {PERMISSION_LEVEL_LABELS[perm.level] ?? perm.level}
              </p>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{perm.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Decided Actions */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Processed Decisions ({history.length})
          </h3>
          <div className="overflow-x-auto panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-medium">Action</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {item.title}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">{item.actionType}</td>
                    <td className="py-3 px-4 capitalize font-medium">{item.status}</td>
                    <td className="py-3 px-4 text-slate-500">{item.decisionNote || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Immutable Audit Log */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Audit Log ({logs.length})
        </h3>
        <div className="overflow-x-auto panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">Time</th>
                <th className="py-3 px-4 font-medium">Actor</th>
                <th className="py-3 px-4 font-medium">Environment</th>
                <th className="py-3 px-4 font-medium">Event</th>
                <th className="py-3 px-4 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-slate-500">
                    No audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                logs.slice(0, 25).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {log.actorEmail}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{log.environment}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
                      {log.action}
                    </td>
                    <td
                      className={`py-2.5 px-4 capitalize font-medium ${
                        log.outcome === 'denied' || log.outcome === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {log.outcome}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
