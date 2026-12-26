import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  Pencil,
  Check,
  X,
  Search,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { getNextTaskStatus } from '../../utils/twin-helpers';

interface ProjectRow {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  status: 'completed' | 'ongoing' | 'concept';
  visibility: 'public' | 'private';
  role: string;
  timeline: string;
  techStack: string[];
}

interface TaskRow {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
  dueDate?: string | null;
}

export function ProjectsAndTasksView({ onChanged }: { onChanged?: () => void }) {
  const [tab, setTab] = useState<'projects' | 'tasks'>('projects');
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Project form
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pTagline, setPTagline] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pStatus, setPStatus] = useState<'completed' | 'ongoing' | 'concept'>('ongoing');
  const [pVis, setPVis] = useState<'public' | 'private'>('public');

  // Inline project edit state
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [eName, setEName] = useState('');
  const [eTagline, setETagline] = useState('');
  const [eDesc, setEDesc] = useState('');
  const [eVis, setEVis] = useState<'public' | 'private'>('public');

  // Task form & filters
  const [tTitle, setTTitle] = useState('');
  const [tPriority, setTPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [tDue, setTDue] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, tRes] = await Promise.all([
        authFetch('/api/private/projects'),
        authFetch('/api/private/tasks'),
      ]);
      const pJson = await pRes.json();
      const tJson = await tRes.json();
      setProjects(pJson.projects ?? []);
      setTasks(tJson.tasks ?? []);
    } catch {
      setError('Unable to load projects and tasks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/private/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: pName,
        tagline: pTagline,
        description: pDesc,
        status: pStatus,
        visibility: pVis,
      }),
    });
    if (!res.ok) {
      setError('Could not create project.');
      return;
    }
    setPName('');
    setPTagline('');
    setPDesc('');
    setShowProjectForm(false);
    await loadAll();
    onChanged?.();
  };

  const updateProjectStatus = async (id: string, status: ProjectRow['status']) => {
    await authFetch(`/api/private/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
    onChanged?.();
  };

  const startEditProject = (p: ProjectRow) => {
    setEditingProjId(p.id);
    setEName(p.name);
    setETagline(p.tagline);
    setEDesc(p.description);
    setEVis(p.visibility);
  };

  const saveEditProject = async (id: string) => {
    if (!eName.trim()) return;
    const res = await authFetch(`/api/private/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: eName.trim(),
        tagline: eTagline.trim(),
        description: eDesc.trim(),
        visibility: eVis,
      }),
    });
    if (!res.ok) {
      setError('Could not update project.');
      return;
    }
    setEditingProjId(null);
    await loadAll();
    onChanged?.();
  };

  const deleteProject = async (id: string) => {
    await authFetch(`/api/private/projects/${id}`, { method: 'DELETE' });
    await loadAll();
    onChanged?.();
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    await authFetch('/api/private/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: tTitle.trim(),
        priority: tPriority,
        dueDate: tDue || null,
      }),
    });
    setTTitle('');
    setTDue('');
    await loadAll();
    onChanged?.();
  };

  const cycleTaskStatus = async (task: TaskRow) => {
    const next = getNextTaskStatus(task.status);
    await authFetch(`/api/private/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await loadAll();
    onChanged?.();
  };

  const deleteTask = async (id: string) => {
    await authFetch(`/api/private/tasks/${id}`, { method: 'DELETE' });
    await loadAll();
    onChanged?.();
  };

  const filteredTasks = tasks.filter((t) => {
    const matchPriority = taskPriorityFilter === 'all' || t.priority === taskPriorityFilter;
    const q = taskSearch.trim().toLowerCase();
    const matchSearch = !q || t.title.toLowerCase().includes(q);
    return matchPriority && matchSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_10px_24px_-10px_rgba(16,185,129,0.65)] shrink-0">
            <FolderKanban className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Projects &amp; Tasks
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage public portfolio entries accurately and track private daily priorities.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('projects')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'projects'
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Projects ({projects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'tasks'
                  ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm ring-1 ring-blue-200/70 dark:ring-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tasks ({tasks.filter((t) => t.status !== 'done').length} open)
            </button>
          </div>

          {tab === 'projects' && (
            <button
              type="button"
              onClick={() => setShowProjectForm((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === 'projects' ? (
        <div className="space-y-4">
          {showProjectForm && (
            <form
              onSubmit={createProject}
              className="p-6 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="proj-name" className="block text-xs font-medium mb-1">
                    Project Name
                  </label>
                  <input
                    id="proj-name"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="proj-tag" className="block text-xs font-medium mb-1">
                    Tagline
                  </label>
                  <input
                    id="proj-tag"
                    required
                    value={pTagline}
                    onChange={(e) => setPTagline(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="proj-status" className="block text-xs font-medium mb-1">
                    Stage
                  </label>
                  <select
                    id="proj-status"
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as ProjectRow['status'])}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  >
                    <option value="ongoing">Ongoing</option>
                    <option value="completed">Completed</option>
                    <option value="concept">Concept / Idea</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="proj-vis" className="block text-xs font-medium mb-1">
                    Visibility
                  </label>
                  <select
                    id="proj-vis"
                    value={pVis}
                    onChange={(e) => setPVis(e.target.value as 'public' | 'private')}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="proj-desc" className="block text-xs font-medium mb-1">
                  Description
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProjectForm(false)}
                  className="px-4 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer"
                >
                  Save Project
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="text-sm text-slate-500 py-8">Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#0F131C]/50 text-center">
              <FolderKanban className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2.5" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No projects yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Add a project so your digital twin describes your work accurately.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((p) => {
                const isEditing = editingProjId === p.id;
                const stageBadge =
                  p.status === 'completed'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    : p.status === 'ongoing'
                      ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-sky-300 dark:border-blue-500/30'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
                return (
                  <article
                    key={p.id}
                    className="p-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors flex flex-col justify-between gap-4"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <input
                          value={eName}
                          onChange={(e) => setEName(e.target.value)}
                          aria-label="Edit project name"
                          className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                        />
                        <input
                          value={eTagline}
                          onChange={(e) => setETagline(e.target.value)}
                          aria-label="Edit project tagline"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                        />
                        <textarea
                          rows={3}
                          value={eDesc}
                          onChange={(e) => setEDesc(e.target.value)}
                          aria-label="Edit project description"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            aria-label="Edit project visibility"
                            value={eVis}
                            onChange={(e) => setEVis(e.target.value as 'public' | 'private')}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#141A26]"
                          >
                            <option value="public">Public</option>
                            <option value="private">Private</option>
                          </select>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingProjId(null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveEditProject(p.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-lg cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                            <span className="truncate">{p.category} · <span className="capitalize">{p.visibility}</span></span>
                            <select
                              aria-label={`Status for ${p.name}`}
                              value={p.status}
                              onChange={(e) => void updateProjectStatus(p.id, e.target.value as ProjectRow['status'])}
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-lg border capitalize cursor-pointer ${stageBadge}`}
                            >
                              <option value="completed">Completed</option>
                              <option value="ongoing">Ongoing</option>
                              <option value="concept">Concept</option>
                            </select>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {p.name}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                            {p.tagline}
                          </p>
                          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                            {p.description}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                          <span className="truncate">{p.role} · {p.timeline}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              aria-label={`Edit ${p.name}`}
                              onClick={() => startEditProject(p)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${p.name}`}
                              onClick={() => void deleteProject(p.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={createTask}
            className="p-4 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors flex flex-col sm:flex-row gap-3"
          >
            <label htmlFor="new-task-title" className="sr-only">
              New task title
            </label>
            <input
              id="new-task-title"
              required
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              placeholder="Add a personal task..."
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
            />
            <select
              aria-label="Task priority"
              value={tPriority}
              onChange={(e) => setTPriority(e.target.value as TaskRow['priority'])}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <input
              type="date"
              aria-label="Due date"
              value={tDue}
              onChange={(e) => setTDue(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700/90 bg-[#FAF8F5] dark:bg-[#141A26] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45 focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] hover:brightness-110 shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] rounded-xl transition cursor-pointer whitespace-nowrap"
            >
              Add Task
            </button>
          </form>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
              {(['all', 'high', 'medium', 'low'] as const).map((prio) => (
                <button
                  key={prio}
                  type="button"
                  onClick={() => setTaskPriorityFilter(prio)}
                  className={`px-3 py-1 text-xs font-medium capitalize rounded-lg cursor-pointer ${
                    taskPriorityFilter === prio
                      ? 'bg-white dark:bg-[#151B27] text-blue-800 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {prio}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Filter tasks..."
                aria-label="Filter tasks"
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F131C]/90 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/45"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_36px_-26px_rgba(15,23,42,0.22)] hover:border-slate-300 dark:hover:border-slate-600/80 transition-colors overflow-hidden">
            {filteredTasks.length === 0 ? (
              <p className="p-8 text-sm text-center text-slate-500">
                {tasks.length === 0 ? 'No private tasks yet.' : 'No tasks match your current filters.'}
              </p>
            ) : (
              filteredTasks.map((task) => {
                const prioDot =
                  task.priority === 'high'
                    ? 'text-rose-600 dark:text-rose-400'
                    : task.priority === 'medium'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-sky-600 dark:text-sky-400';
                return (
                  <div key={task.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                    <button
                      type="button"
                      onClick={() => void cycleTaskStatus(task)}
                      title="Click to cycle: To do → In progress → Done"
                      className="flex items-start gap-3 text-left flex-1 cursor-pointer min-w-0"
                    >
                      {task.status === 'done' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : task.status === 'in_progress' ? (
                        <Clock className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            task.status === 'done'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize flex flex-wrap items-center gap-x-1.5">
                          <span className={prioDot}>{task.priority} priority</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.status.replace('_', ' ')}</span>
                          {task.dueDate ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Due {task.dueDate}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete task ${task.title}`}
                      onClick={() => void deleteTask(task.id)}
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
