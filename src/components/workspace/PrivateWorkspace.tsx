import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  Brain,
  FolderKanban,
  ShieldCheck,
  History,
  UserCog,
  Settings,
  ExternalLink,
  LogOut,
  Menu,
  X,
  Sparkles,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { authFetch, logOut } from '../../lib/firebase';
import { SafeImage } from '../ui/SafeImage';
import { ThemeToggle } from '../ui/ThemeToggle';
import { PROJECT_IMAGES } from '../../shared/constants';
import { DashboardOverview, type DashboardData } from './DashboardOverview';
import { PrivateChatView } from './PrivateChatView';
import { KnowledgeManager } from './KnowledgeManager';
import { MemoryManager } from './MemoryManager';
import { ProjectsAndTasksView } from './ProjectsAndTasksView';
import { ApprovalCenterView } from './ApprovalCenterView';
import { ConversationHistoryView, ProfileAndSettingsView } from './HistoryAndSettingsView';
import { QuickTrainModal } from './QuickTrainModal';

export type WorkspaceSection =
  | 'dashboard'
  | 'chat'
  | 'knowledge'
  | 'memory'
  | 'projects'
  | 'approvals'
  | 'history'
  | 'profile'
  | 'settings';

interface NavItem {
  id: WorkspaceSection;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'chat', label: 'AI Conversation', icon: MessageSquare },
      { id: 'projects', label: 'Projects & Tasks', icon: FolderKanban },
    ],
  },
  {
    title: 'Second Brain',
    items: [
      { id: 'knowledge', label: 'Knowledge & Sync', icon: BookOpen },
      { id: 'memory', label: 'Memory Layers', icon: Brain },
      { id: 'history', label: 'History', icon: History },
    ],
  },
  {
    title: 'Control & Voice',
    items: [
      { id: 'approvals', label: 'Approval Center', icon: ShieldCheck },
      { id: 'profile', label: 'Train Twin', icon: UserCog },
      { id: 'settings', label: 'Integrations', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

interface PrivateWorkspaceProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  section: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenPublic: () => void;
  onBackHome: () => void;
  onAccessDenied: () => void;
}

export function PrivateWorkspace({
  theme,
  onToggleTheme,
  section,
  onSelectSection,
  onOpenPublic,
  onBackHome,
  onAccessDenied,
}: PrivateWorkspaceProps) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dueSyncCount, setDueSyncCount] = useState(0);
  const [syncSourcesCount, setSyncSourcesCount] = useState(0);
  const [knowledgeInitialTab, setKnowledgeInitialTab] = useState<'entries' | 'documents' | 'sync'>('entries');
  const [knowledgeInitialPaste, setKnowledgeInitialPaste] = useState(false);
  const [quickTrainOpen, setQuickTrainOpen] = useState(false);
  const [quickTrainTab, setQuickTrainTab] = useState<'knowledge' | 'memory' | 'task' | 'jump'>('knowledge');

  const loadDashboard = useCallback(async () => {
    try {
      const [dashRes, syncRes] = await Promise.all([
        authFetch('/api/private/dashboard'),
        authFetch('/api/private/sync/sources'),
      ]);
      if (dashRes.status === 401 || dashRes.status === 403) {
        onAccessDenied();
        return;
      }
      const json = (await dashRes.json()) as DashboardData;
      setDashboard(json);
      if (syncRes.ok) {
        const sJson = (await syncRes.json()) as { dueCount?: number; sources?: unknown[] };
        setDueSyncCount(sJson.dueCount ?? 0);
        setSyncSourcesCount(Array.isArray(sJson.sources) ? sJson.sources.length : 0);
      }
    } catch {
      // Transient fetch error
    } finally {
      setLoading(false);
    }
  }, [onAccessDenied]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Global Cmd+K / Ctrl+K shortcut for Quick Train & Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickTrainTab('jump');
        setQuickTrainOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentItem = ALL_NAV_ITEMS.find((i) => i.id === section);
  const currentLabel = currentItem?.label ?? 'Dashboard';
  const currentGroup =
    NAV_GROUPS.find((g) => g.items.some((i) => i.id === section))?.title ?? 'Workspace';

  const handleNav = (id: WorkspaceSection) => {
    if (id !== 'knowledge') {
      setKnowledgeInitialTab('entries');
      setKnowledgeInitialPaste(false);
    }
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const openSyncStudio = (showPaste = false) => {
    setKnowledgeInitialTab('sync');
    setKnowledgeInitialPaste(showPaste);
    onSelectSection('knowledge');
  };

  const pendingCount = dashboard?.stats.pendingActions ?? 0;

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] dark:bg-[#090B0E] text-[#111315] dark:text-[#E5E7EB] flex overflow-x-clip">
      {/* Ambient decorative backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute inset-0 bg-studio-mesh opacity-95" />
        <div className="absolute inset-0 bg-studio-grid opacity-30 dark:opacity-20" />
        <div className="animate-aurora absolute -top-28 right-[8%] w-[32rem] h-[32rem] rounded-full bg-blue-500/[0.09] dark:bg-blue-600/[0.12] blur-[110px]" />
        <div className="animate-aurora absolute bottom-[-8rem] left-[18%] w-[28rem] h-[28rem] rounded-full bg-amber-400/[0.09] dark:bg-amber-500/[0.08] blur-[100px]" />
      </div>

      {/* Desktop Frosted Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col sticky top-0 h-screen z-20 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/82 dark:bg-[#0C1018]/84 backdrop-blur-2xl">
        {/* Brand Header */}
        <div className="relative h-16 px-5 flex items-center shrink-0">
          <button
            type="button"
            onClick={onBackHome}
            className="group flex items-center gap-3 font-display text-base font-bold tracking-tight text-[#111315] dark:text-white cursor-pointer"
          >
            <span className="relative shrink-0">
              <span
                aria-hidden="true"
                className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-[#1D4ED8] via-[#0EA5E9] to-[#F59E0B] opacity-75 blur-[2px] group-hover:opacity-100 transition-opacity"
              />
              <SafeImage
                src={PROJECT_IMAGES.davidPortrait}
                alt="David Okereke Chidozie"
                fallbackTitle="DO"
                className="relative w-8 h-8 rounded-full object-cover object-top border border-white/80 dark:border-slate-900"
              />
            </span>
            <span className="flex flex-col items-start leading-tight">
              <span>DavidOkereke AI</span>
              <span className="text-[10px] font-sans font-semibold text-blue-700 dark:text-sky-400 tracking-wide">
                Owner Studio
              </span>
            </span>
          </button>
          <div className="hairline-gradient absolute bottom-0 inset-x-0" aria-hidden="true" />
        </div>

        {/* Quick Train CTA inside sidebar */}
        <div className="px-3.5 pt-4">
          <button
            type="button"
            onClick={() => {
              setQuickTrainTab('knowledge');
              setQuickTrainOpen(true);
            }}
            className="btn-shine relative overflow-hidden w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9] rounded-xl shadow-[0_12px_24px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Quick Train Twin</span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/20 text-white/95">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Workspace navigation" className="flex-1 px-3.5 py-5 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                        active
                          ? 'text-blue-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="workspace-nav-active"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-50 via-sky-50/70 to-amber-50/40 dark:from-blue-600/20 dark:via-sky-500/12 dark:to-amber-500/10 border border-blue-200/80 dark:border-blue-500/30 shadow-[0_8px_20px_-14px_rgba(29,78,216,0.45)]"
                        />
                      )}
                      {active && (
                        <motion.span
                          layoutId="workspace-nav-bar"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-[#1D4ED8] via-[#0EA5E9] to-[#F59E0B]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? 'bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white shadow-sm'
                              : 'bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span className="whitespace-nowrap truncate">{item.label}</span>
                      </span>
                      {item.id === 'approvals' && pendingCount > 0 && (
                        <span className="relative z-10 inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-mono font-semibold tabular-nums bg-amber-100 text-amber-800 border border-amber-200/80 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                          {pendingCount}
                        </span>
                      )}
                      {item.id === 'knowledge' && dueSyncCount > 0 && (
                        <span
                          title={`${dueSyncCount} sync source${dueSyncCount === 1 ? '' : 's'} due for review`}
                          className="relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono font-semibold tabular-nums bg-sky-100 text-sky-800 border border-sky-200/80 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30"
                        >
                          {dueSyncCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Owner Identity Mini Card & Footer Links */}
        <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
          <div className="panel-accent-top relative overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-br from-slate-50/90 via-white to-blue-50/40 dark:from-[#121826]/90 dark:via-[#0F131C]/90 dark:to-blue-950/25 p-3">
            <div className="flex items-center gap-2.5">
              <div className="relative shrink-0">
                <SafeImage
                  src={PROJECT_IMAGES.davidPortrait}
                  alt="David Okereke"
                  fallbackTitle="DO"
                  className="w-9 h-9 rounded-full object-cover object-top ring-2 ring-blue-500/25"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#0F131C]"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {dashboard?.profile.displayName || 'David Okereke'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {dashboard
                    ? `${dashboard.stats.knowledgeTotal} KB · ${dashboard.stats.memoriesTotal} memories`
                    : 'Private Twin Ready'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenPublic}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Public Twin</span>
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100/70 dark:bg-slate-800/50 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative w-72 max-w-[85vw] bg-white/95 dark:bg-[#0D121D]/95 backdrop-blur-xl h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10 shadow-2xl"
            >
              <div className="relative h-16 px-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SafeImage
                    src={PROJECT_IMAGES.davidPortrait}
                    alt="David Okereke"
                    fallbackTitle="DO"
                    className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-blue-500/30"
                  />
                  <span className="font-display text-base font-bold">DavidOkereke AI</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="hairline-gradient absolute bottom-0 inset-x-0" aria-hidden="true" />
              </div>

              <div className="px-3.5 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setQuickTrainTab('knowledge');
                    setQuickTrainOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Quick Train Twin</span>
                </button>
              </div>

              <nav className="flex-1 p-3.5 space-y-5 overflow-y-auto">
                {NAV_GROUPS.map((group) => (
                  <div key={group.title}>
                    <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                      {group.title}
                    </p>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = section === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNav(item.id)}
                            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl cursor-pointer transition-colors ${
                              active
                                ? 'bg-gradient-to-r from-blue-50 to-amber-50/40 text-blue-900 border border-blue-200/80 dark:from-blue-600/20 dark:to-amber-500/10 dark:text-white dark:border-blue-500/30'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="flex items-center gap-3">
                              <Icon className="w-4 h-4" aria-hidden="true" />
                              <span>{item.label}</span>
                            </span>
                            {item.id === 'approvals' && pendingCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                {pendingCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>

              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenPublic();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>Open Public Twin</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="w-full flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 rounded-lg hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="relative h-16 px-4 sm:px-6 lg:px-8 bg-white/80 dark:bg-[#0B0F17]/80 backdrop-blur-xl flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                {currentGroup}
              </span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {currentLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickTrainTab('knowledge');
                setQuickTrainOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-blue-200/90 dark:border-blue-500/35 bg-blue-50/70 dark:bg-blue-500/15 text-blue-800 dark:text-sky-300 hover:bg-blue-100/80 dark:hover:bg-blue-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Quick Train</span>
            </button>
            {section !== 'chat' && (
              <button
                type="button"
                onClick={() => handleNav('chat')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-600/60 hover:text-blue-700 dark:hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Quick Chat</span>
              </button>
            )}
            {section !== 'profile' && (
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] text-white shadow-[0_8px_18px_-10px_rgba(29,78,216,0.7)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Train Voice</span>
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>

          <div className="hairline-gradient absolute bottom-0 inset-x-0" aria-hidden="true" />
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              {section === 'dashboard' &&
                (loading || !dashboard ? (
                  <div className="space-y-6">
                    <div className="h-44 rounded-3xl border border-slate-200/70 dark:border-slate-800/80 bg-white/70 dark:bg-[#0F131C]/70 animate-pulse" />
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[0, 1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="h-32 rounded-2xl border border-slate-200/70 dark:border-slate-800/80 bg-white/70 dark:bg-[#0F131C]/70 animate-pulse"
                        />
                      ))}
                    </div>
                    <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                      Loading your private digital twin...
                    </p>
                  </div>
                ) : (
                  <DashboardOverview
                    data={dashboard}
                    dueSyncCount={dueSyncCount}
                    syncSourcesCount={syncSourcesCount}
                    onOpenSync={() => openSyncStudio(false)}
                    onQuickTrain={() => {
                      setQuickTrainTab('knowledge');
                      setQuickTrainOpen(true);
                    }}
                    onNavigate={(sec) => onSelectSection(sec as WorkspaceSection)}
                  />
                ))}

              {section === 'chat' && (
                <PrivateChatView
                  greeting={dashboard?.preferences?.privateGreeting}
                  onActionProposed={() => void loadDashboard()}
                  onOpenSync={(showPaste) => openSyncStudio(Boolean(showPaste))}
                />
              )}

              {section === 'knowledge' && (
                <KnowledgeManager
                  initialTab={knowledgeInitialTab}
                  initialShowPaste={knowledgeInitialPaste}
                  onChanged={() => void loadDashboard()}
                />
              )}
              {section === 'memory' && <MemoryManager onChanged={() => void loadDashboard()} />}
              {section === 'projects' && <ProjectsAndTasksView onChanged={() => void loadDashboard()} />}
              {section === 'approvals' && <ApprovalCenterView onChanged={() => void loadDashboard()} />}
              {section === 'history' && <ConversationHistoryView />}
              {section === 'profile' && (
                <ProfileAndSettingsView
                  mode="profile"
                  onSaved={() => void loadDashboard()}
                  onNavigate={(sec) => onSelectSection(sec as WorkspaceSection)}
                  onOpenSync={() => openSyncStudio(false)}
                />
              )}
              {section === 'settings' && (
                <ProfileAndSettingsView
                  mode="settings"
                  onSaved={() => void loadDashboard()}
                  onNavigate={(sec) => onSelectSection(sec as WorkspaceSection)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global Quick Train & Command Palette */}
      <QuickTrainModal
        open={quickTrainOpen}
        initialTab={quickTrainTab}
        onClose={() => setQuickTrainOpen(false)}
        onNavigate={handleNav}
        onDataChanged={() => void loadDashboard()}
      />
    </div>
  );
}
