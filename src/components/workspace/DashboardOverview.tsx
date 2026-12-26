import {
  ArrowRight,
  CheckSquare,
  ShieldCheck,
  MessageSquare,
  BookOpen,
  Brain,
  Sparkles,
  UserCog,
  FileText,
  Mail,
  Zap,
  CheckCircle2,
  Clock,
  RefreshCw,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { SpotlightCard } from '../ui/SpotlightCard';
import { SafeImage } from '../ui/SafeImage';
import { PROJECT_IMAGES } from '../../shared/constants';
import { computeTwinReadinessScore } from '../../utils/twin-helpers';

export interface DashboardData {
  profile: {
    fullName: string;
    displayName: string;
    headline?: string;
    bio?: string;
    personalityConfig?: {
      rules?: string[];
    };
  };
  preferences: {
    privateGreeting?: string;
    defaultModel?: string;
  } | null;
  stats: {
    knowledgeTotal: number;
    knowledgePublic: number;
    knowledgePrivate: number;
    memoriesTotal: number;
    memoriesPermanent: number;
    memoriesWorking: number;
    memoriesEpisodic: number;
    memoriesConflicts: number;
    projectsTotal: number;
    tasksOpen: number;
    pendingActions: number;
    documentsTotal: number;
    documentChunksTotal: number;
    totalTokens: number;
    inquiriesNew: number;
    conversationsTotal: number;
  };
  recentConversations: Array<{
    id: string;
    title: string;
    environment: string;
    channel: string;
    updatedAt: string;
  }>;
  projects: Array<{
    id: string;
    name: string;
    status: string;
    visibility: string;
    tagline: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    dueDate?: string | null;
  }>;
  pendingActionItems: Array<{
    id: string;
    title: string;
    actionType: string;
    permissionLevel: string;
    summary: string;
  }>;
  recentUsage: Array<{
    id: string;
    environment: string;
    totalTokens: number;
    latencyMs: number;
    createdAt: string;
  }>;
  recentInquiries: Array<{
    id: string;
    name: string;
    email: string;
    inquiryType: string;
    status: string;
    createdAt: string;
  }>;
}

interface DashboardOverviewProps {
  data: DashboardData;
  onNavigate: (section: string) => void;
  dueSyncCount?: number;
  syncSourcesCount?: number;
  onOpenSync?: () => void;
  onQuickTrain?: () => void;
}

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const DONUT_COLORS = ['#1D4ED8', '#0EA5E9', '#F59E0B'];

export function DashboardOverview({
  data,
  onNavigate,
  dueSyncCount = 0,
  syncSourcesCount = 0,
  onOpenSync,
  onQuickTrain,
}: DashboardOverviewProps) {
  const usageSeries = data.recentUsage.map((row, idx) => ({
    label: `#${idx + 1}`,
    tokens: row.totalTokens,
    env: row.environment,
  }));

  const fallbackDistribution = [
    { label: 'Perm', tokens: data.stats.memoriesPermanent * 100 },
    { label: 'Work', tokens: data.stats.memoriesWorking * 100 },
    { label: 'Epis', tokens: data.stats.memoriesEpisodic * 100 },
    { label: 'Public KB', tokens: data.stats.knowledgePublic * 100 },
    { label: 'Private KB', tokens: data.stats.knowledgePrivate * 100 },
  ];

  const isUsageMode = usageSeries.length > 0;
  const useAreaChart = usageSeries.length >= 2;
  const chartData = isUsageMode ? usageSeries : fallbackDistribution;

  const hasMemories = data.stats.memoriesTotal > 0;
  const donutData = hasMemories
    ? [
        { name: 'Permanent', value: data.stats.memoriesPermanent },
        { name: 'Working', value: data.stats.memoriesWorking },
        { name: 'Episodic', value: data.stats.memoriesEpisodic },
      ]
    : [
        { name: 'Public KB', value: Math.max(data.stats.knowledgePublic, 0) },
        { name: 'Private KB', value: Math.max(data.stats.knowledgePrivate, 0) },
        { name: 'Documents', value: Math.max(data.stats.documentsTotal, 0) },
      ];
  const donutTotal = donutData.reduce((acc, item) => acc + item.value, 0);
  const safeDonutData =
    donutTotal > 0 ? donutData : [{ name: 'Ready', value: 1 }];

  const kbTotalSafe = Math.max(data.stats.knowledgeTotal, 1);
  const kbPublicPct = Math.round((data.stats.knowledgePublic / kbTotalSafe) * 100);
  const kbPrivatePct = Math.max(0, 100 - kbPublicPct);

  const memTotalSafe = Math.max(data.stats.memoriesTotal, 1);
  const memPermPct = Math.round((data.stats.memoriesPermanent / memTotalSafe) * 100);
  const memWorkPct = Math.round((data.stats.memoriesWorking / memTotalSafe) * 100);
  const memEpisPct = Math.max(0, 100 - memPermPct - memWorkPct);

  const approvalHealthPct =
    data.stats.pendingActions === 0
      ? 100
      : Math.max(20, 100 - data.stats.pendingActions * 18);

  const taskRatioPct =
    data.stats.tasksOpen + data.stats.projectsTotal === 0
      ? 100
      : Math.round(
          (data.stats.projectsTotal / (data.stats.tasksOpen + data.stats.projectsTotal)) * 100
        );

  const readiness = computeTwinReadinessScore({
    knowledgeCount: data.stats.knowledgeTotal,
    publicKnowledgeCount: data.stats.knowledgePublic,
    memoryCount: data.stats.memoriesTotal,
    rulesCount: data.profile.personalityConfig?.rules?.length ?? 0,
    projectCount: data.stats.projectsTotal,
    hasBio: Boolean(data.profile.bio?.trim()),
    syncSourcesCount,
  });

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Ornate Welcome Hero Command Banner */}
      <SpotlightCard
        hoverLift={false}
        spotlightColor="rgba(14, 165, 233, 0.14)"
        className="panel-accent-top rounded-3xl border border-slate-200/85 dark:border-slate-700/70 bg-gradient-to-br from-white via-[#FBF9F5] to-blue-50/55 dark:from-[#121826] dark:via-[#0F131C] dark:to-blue-950/30 shadow-[0_22px_50px_-28px_rgba(29,78,216,0.28)]"
      >
        {/* Decorative orbital SVG rings */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-[28rem] h-[28rem] text-blue-600/[0.08] dark:text-sky-400/[0.08]"
          viewBox="0 0 400 400"
          fill="none"
        >
          <circle cx="200" cy="200" r="120" stroke="currentColor" strokeWidth="1" strokeDasharray="6 8" />
          <circle cx="200" cy="200" r="168" stroke="currentColor" strokeWidth="1" strokeDasharray="3 10" />
          <circle cx="200" cy="200" r="196" stroke="currentColor" strokeWidth="0.75" />
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-12 w-72 h-72 rounded-full bg-amber-400/[0.12] dark:bg-amber-500/[0.08] blur-3xl"
        />

        <div className="relative p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
              <div className="relative shrink-0">
                <div
                  aria-hidden="true"
                  className="animate-halo-breathe absolute -inset-1.5 rounded-2xl bg-gradient-to-tr from-[#1D4ED8]/50 via-[#0EA5E9]/40 to-[#F59E0B]/45 blur-md"
                />
                <SafeImage
                  src={PROJECT_IMAGES.davidPortrait}
                  alt={data.profile.fullName || 'David Okereke Chidozie'}
                  fallbackTitle="DO"
                  className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover object-top border-2 border-white dark:border-slate-800 shadow-lg"
                />
              </div>

              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50/90 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/25 text-[11px] font-semibold text-blue-800 dark:text-sky-300 mb-2">
                  <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
                  <span>Owner Command Studio</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {getGreetingByHour()},{' '}
                  <span className="text-twin-gradient">{data.profile.displayName || 'David'}</span>
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  {data.preferences?.privateGreeting ??
                    'Your knowledge base, three-layer memory, active projects, tasks, and pending approvals are organized and ready.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="btn-shine relative overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9] rounded-xl shadow-[0_12px_28px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Open AI Chat</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserCog className="w-4 h-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                <span>Train Twin &amp; Voice</span>
              </button>
            </div>
          </div>

          {/* Inline 4-stat micro-strip */}
          <div className="pt-5 border-t border-slate-200/75 dark:border-slate-700/60 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Conversations',
                value: data.stats.conversationsTotal,
                icon: MessageSquare,
                color: 'text-blue-700 dark:text-sky-400',
              },
              {
                label: 'Indexed Chunks',
                value: data.stats.documentChunksTotal,
                icon: FileText,
                color: 'text-sky-700 dark:text-cyan-400',
              },
              {
                label: 'Tokens Logged',
                value: data.stats.totalTokens.toLocaleString(),
                icon: Zap,
                color: 'text-amber-600 dark:text-amber-400',
              },
              {
                label: 'Unread Inquiries',
                value: data.stats.inquiriesNew,
                icon: Mail,
                color: 'text-emerald-700 dark:text-emerald-400',
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white/75 dark:bg-[#0B0F17]/55 border border-slate-200/70 dark:border-slate-700/50"
                >
                  <span className={`w-8 h-8 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 flex items-center justify-center shrink-0 ${stat.color}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {stat.label}
                    </p>
                    <p className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white leading-snug">
                      {stat.value}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </SpotlightCard>

      {/* 4 Decorative KPI Cards with Gradient Medallions & Mini Ratio Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SpotlightCard
          delay={0.04}
          spotlightColor="rgba(29, 78, 216, 0.14)"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.22)]"
        >
          <button
            type="button"
            onClick={() => onNavigate('knowledge')}
            className="w-full h-full p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Knowledge Entries
                </p>
                <p className="mt-1.5 text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.stats.knowledgeTotal}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(29,78,216,0.75)] shrink-0">
                <BookOpen className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div className="h-full bg-[#1D4ED8]" style={{ width: `${kbPublicPct}%` }} />
                <div className="h-full bg-[#0EA5E9]" style={{ width: `${kbPrivatePct}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {data.stats.knowledgePublic} public · {data.stats.knowledgePrivate} private
              </p>
            </div>
          </button>
        </SpotlightCard>

        <SpotlightCard
          delay={0.08}
          spotlightColor="rgba(14, 165, 233, 0.14)"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.22)]"
        >
          <button
            type="button"
            onClick={() => onNavigate('memory')}
            className="w-full h-full p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Memory Items
                </p>
                <p className="mt-1.5 text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.stats.memoriesTotal}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(14,165,233,0.75)] shrink-0">
                <Brain className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div className="h-full bg-[#1D4ED8]" style={{ width: `${memPermPct}%` }} />
                <div className="h-full bg-[#0EA5E9]" style={{ width: `${memWorkPct}%` }} />
                <div className="h-full bg-[#F59E0B]" style={{ width: `${memEpisPct}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {data.stats.memoriesPermanent} perm · {data.stats.memoriesWorking} work · {data.stats.memoriesEpisodic} epis
              </p>
            </div>
          </button>
        </SpotlightCard>

        <SpotlightCard
          delay={0.12}
          spotlightColor="rgba(245, 158, 11, 0.16)"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.22)]"
        >
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="w-full h-full p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pending Approvals
                </p>
                <p className="mt-1.5 text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.stats.pendingActions}
                </p>
              </div>
              <span
                className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 ${
                  data.stats.pendingActions > 0
                    ? 'bg-gradient-to-br from-[#F59E0B] to-[#EA580C] shadow-[0_8px_20px_-8px_rgba(245,158,11,0.75)]'
                    : 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.65)]'
                }`}
              >
                <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    data.stats.pendingActions > 0
                      ? 'bg-gradient-to-r from-[#F59E0B] to-[#EA580C]'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                  }`}
                  style={{ width: `${approvalHealthPct}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {data.stats.pendingActions > 0 ? 'Waiting for explicit review' : 'All caught up'}
              </p>
            </div>
          </button>
        </SpotlightCard>

        <SpotlightCard
          delay={0.16}
          spotlightColor="rgba(16, 185, 129, 0.14)"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.22)]"
        >
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="w-full h-full p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Open Tasks
                </p>
                <p className="mt-1.5 text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.stats.tasksOpen}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-[#0EA5E9] text-white flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(16,185,129,0.7)] shrink-0">
                <CheckSquare className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
            </div>
            <div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-[#0EA5E9]"
                  style={{ width: `${Math.max(taskRatioPct, 12)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {data.stats.projectsTotal} active projects · {data.stats.documentsTotal} docs
              </p>
            </div>
          </button>
        </SpotlightCard>
      </div>

      {/* Analytics Row: 7-col Smooth Gradient Chart + 5-col Composition Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SpotlightCard
          hoverLift={false}
          className="lg:col-span-7 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-6 shadow-[0_16px_40px_-28px_rgba(15,23,42,0.25)]"
        >
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {isUsageMode ? 'Recent AI Token Usage' : 'Knowledge & Memory Distribution'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isUsageMode
                  ? `${data.stats.totalTokens.toLocaleString()} total tokens logged across recent turns`
                  : `${data.stats.documentChunksTotal} indexed document chunks ready`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
            >
              Integrations
            </button>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {useAreaChart ? (
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="twinUsageFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1D4ED8" stopOpacity={0.38} />
                      <stop offset="65%" stopColor="#0EA5E9" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="twinUsageStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#1D4ED8" />
                      <stop offset="55%" stopColor="#0EA5E9" />
                      <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" stroke="rgba(148,163,184,0.18)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(15, 23, 42, 0.94)',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                      boxShadow: '0 16px 32px -12px rgba(0,0,0,0.45)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="tokens"
                    stroke="url(#twinUsageStroke)"
                    strokeWidth={2.75}
                    fill="url(#twinUsageFill)"
                    activeDot={{ r: 5, fill: '#0EA5E9', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="twinBarFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0EA5E9" />
                      <stop offset="100%" stopColor="#1D4ED8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" stroke="rgba(148,163,184,0.18)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(15, 23, 42, 0.94)',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="tokens" fill="url(#twinBarFill)" radius={[8, 8, 2, 2]} maxBarSize={54} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </SpotlightCard>

        {/* Composition Donut */}
        <SpotlightCard
          hoverLift={false}
          className="lg:col-span-5 panel-accent-top rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-6 shadow-[0_16px_40px_-28px_rgba(15,23,42,0.25)]"
        >
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {hasMemories ? 'Memory Layer Mix' : 'Knowledge Composition'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {hasMemories
                  ? 'Balance across your three memory tiers'
                  : 'Breakdown of stored knowledge and documents'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(hasMemories ? 'memory' : 'knowledge')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
            >
              Inspect
            </button>
          </div>

          <div className="relative h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={safeDonutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={4}
                  stroke="none"
                >
                  {safeDonutData.map((entry, idx) => (
                    <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.94)',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none">
                {donutTotal}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                {hasMemories ? 'Memories' : 'Records'}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {donutData.map((item, idx) => (
              <div
                key={item.name}
                className="rounded-xl border border-slate-200/75 dark:border-slate-700/60 bg-slate-50/75 dark:bg-[#0B0F17]/55 px-2.5 py-2 text-center"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                  />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                    {item.name}
                  </span>
                </div>
                <p className="mt-1 font-display text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </SpotlightCard>
      </div>

      {/* Knowledge Freshness & Periodic Sync Callout */}
      <section className="relative overflow-hidden rounded-2xl border border-blue-200/75 dark:border-blue-500/25 bg-gradient-to-r from-white via-sky-50/45 to-blue-50/35 dark:from-[#0F131C]/95 dark:via-sky-950/20 dark:to-blue-950/25 p-5 sm:p-6 shadow-[0_14px_34px_-24px_rgba(29,78,216,0.22)]">
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-[#1D4ED8] via-[#0EA5E9] to-[#F59E0B] opacity-80"
        />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1D4ED8] via-[#0EA5E9] to-cyan-400 text-white flex items-center justify-center shrink-0 shadow-[0_10px_24px_-10px_rgba(29,78,216,0.65)]">
              <RefreshCw className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Continuous Training &amp; Source Sync
                </h2>
                {dueSyncCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    {dueSyncCount} due for review
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    All sources current
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                Pull fresh updates from LinkedIn, your portfolio, and GitHub — or add new facts instantly. You approve every update before it enters your twin.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onQuickTrain && (
              <button
                type="button"
                onClick={onQuickTrain}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 hover:border-blue-300 dark:hover:border-blue-500/60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                <span>Quick Train</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (onOpenSync ? onOpenSync() : onNavigate('knowledge'))}
              className="btn-shine relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] rounded-xl shadow-[0_10px_22px_-12px_rgba(29,78,216,0.75)] hover:brightness-110 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sync Sources Now</span>
            </button>
          </div>
        </div>

        {/* Twin Readiness Meter */}
        <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-700/50 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3 min-w-[180px]">
            <span className="font-display text-lg font-bold tabular-nums text-[#1D4ED8] dark:text-sky-400">
              {readiness.score}%
            </span>
            <div>
              <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                {readiness.label}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Training Readiness
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-1.5">
            <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#0EA5E9] to-[#F59E0B] transition-all duration-500"
                style={{ width: `${Math.max(4, readiness.score)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Next step: {readiness.nextTip}
            </p>
          </div>
        </div>
      </section>

      {/* Pending Approvals Spotlight Strip */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-200/70 dark:border-amber-500/25 bg-gradient-to-r from-white via-amber-50/35 to-white dark:from-[#0F131C]/95 dark:via-amber-950/15 dark:to-[#0F131C]/95 p-6 shadow-[0_14px_34px_-24px_rgba(245,158,11,0.22)]">
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                data.pendingActionItems.length > 0
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
              }`}
            >
              {data.pendingActionItems.length > 0 ? (
                <Clock className="w-4.5 h-4.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4.5 h-4.5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Pending Approvals
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {data.pendingActionItems.length > 0
                  ? `${data.pendingActionItems.length} action${data.pendingActionItems.length === 1 ? '' : 's'} waiting for your explicit review`
                  : 'Everything is clear — no external actions awaiting confirmation.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer self-start sm:self-auto"
          >
            <span>Open Approval Center</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {data.pendingActionItems.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {data.pendingActionItems.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate('approvals')}
                className="group text-left p-4 rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-white/90 dark:bg-[#0B0F17]/70 hover:border-amber-400 dark:hover:border-amber-400/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100/90 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    {item.actionType.replace('_', ' ')}
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {item.summary}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 3-Column Operational Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Conversations */}
        <SpotlightCard
          hoverLift={false}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-6 shadow-[0_14px_34px_-26px_rgba(15,23,42,0.22)]"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Recent Conversations
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              History
            </button>
          </div>
          {data.recentConversations.length === 0 ? (
            <div className="py-8 text-center">
              <MessageSquare className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true" />
              <p className="text-xs text-slate-500 dark:text-slate-400">No conversations yet.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {data.recentConversations.slice(0, 5).map((conv) => (
                <li
                  key={conv.id}
                  className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50/70 dark:bg-[#0B0F17]/45 border border-slate-200/60 dark:border-slate-800/70"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      conv.environment === 'private'
                        ? 'bg-[#1D4ED8]'
                        : conv.channel === 'whatsapp'
                          ? 'bg-emerald-500'
                          : 'bg-[#0EA5E9]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                      {conv.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                      {conv.environment} · {conv.channel}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SpotlightCard>

        {/* Personal Tasks */}
        <SpotlightCard
          hoverLift={false}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-6 shadow-[0_14px_34px_-26px_rgba(15,23,42,0.22)]"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Personal Tasks
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          {data.tasks.length === 0 ? (
            <div className="py-8 text-center">
              <CheckSquare className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true" />
              <p className="text-xs text-slate-500 dark:text-slate-400">No tasks added yet.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {data.tasks.slice(0, 5).map((task) => {
                const dotClass =
                  task.priority === 'high' || task.priority === 'urgent'
                    ? 'bg-rose-500'
                    : task.priority === 'medium'
                      ? 'bg-amber-500'
                      : 'bg-sky-500';
                return (
                  <li
                    key={task.id}
                    className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50/70 dark:bg-[#0B0F17]/45 border border-slate-200/60 dark:border-slate-800/70"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dotClass}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                        {task.status.replace('_', ' ')} · {task.priority} priority
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SpotlightCard>

        {/* Ornate Quick Actions */}
        <SpotlightCard
          hoverLift={false}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/92 p-6 shadow-[0_14px_34px_-26px_rgba(15,23,42,0.22)] flex flex-col justify-between"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
              Quick Actions
            </h3>
            <div className="space-y-2.5">
              {[
                {
                  label: 'Add knowledge entry',
                  section: 'knowledge',
                  icon: BookOpen,
                  tint: 'from-blue-600 to-sky-500',
                },
                {
                  label: 'Review 3-layer memories',
                  section: 'memory',
                  icon: Brain,
                  tint: 'from-sky-500 to-cyan-500',
                },
                {
                  label: 'Tune rules & voice delivery',
                  section: 'profile',
                  icon: UserCog,
                  tint: 'from-indigo-600 to-blue-500',
                },
                {
                  label: 'Open Approval Center',
                  section: 'approvals',
                  icon: ShieldCheck,
                  tint: 'from-amber-500 to-orange-500',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.section}
                    type="button"
                    onClick={() => onNavigate(item.section)}
                    className="group w-full flex items-center justify-between gap-3 p-2.5 pr-3.5 text-sm font-medium rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F17]/45 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-white dark:hover:bg-slate-800/60 transition-all cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-3 text-slate-700 dark:text-slate-100 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg bg-gradient-to-br ${item.tint} text-white flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-blue-700 dark:group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/70 text-xs text-slate-500 dark:text-slate-400">
            {data.stats.inquiriesNew} unread public collaboration{' '}
            {data.stats.inquiriesNew === 1 ? 'inquiry' : 'inquiries'}.
          </p>
        </SpotlightCard>
      </div>
    </div>
  );
}
