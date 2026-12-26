import { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  Brain,
  ExternalLink,
  Lock,
  Sparkles,
} from 'lucide-react';
import { SafeImage } from './ui/SafeImage';
import { ThemeToggle } from './ui/ThemeToggle';
import { MarkdownText } from './ui/MarkdownText';
import { SpotlightCard } from './ui/SpotlightCard';
import { ScrollProgressBar } from './ui/ScrollProgressBar';
import { TwinAvatarStage } from './twin3d/TwinAvatarStage';
import { PROJECT_IMAGES } from '../shared/constants';
import { PORTFOLIO_LINKS } from '../shared/portfolioAssets';

export interface PublicProjectSummary {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  status: string;
  role: string;
  timeline: string;
  techStack: string[];
  url?: string | null;
  repoUrl?: string | null;
  imageUrl?: string | null;
}

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  projects?: PublicProjectSummary[];
  portfolioUrl?: string;
  onOpenPublic: (initialQuestion?: string) => void;
  onOpenPrivate: () => void;
}

interface MarqueeTopic {
  name: string;
  description?: string;
}

const MARQUEE_TOPICS: readonly MarqueeTopic[] = [
  { name: 'Datamesolution Technologies', description: 'Technology and digital services' },
  { name: 'UTME Assist (formerly Jambyte)', description: 'Educational technology and JAMB preparation' },
  { name: 'FUTA M.Tech IT Research', description: 'Postgraduate research in Information Technology' },
  { name: 'Datamesolution Finance', description: 'Financial management technology' },
  { name: 'BizMIO', description: 'Business management and operations' },
  { name: 'Dwellingly', description: 'Property technology' },
  { name: 'AI & Prompt Engineering' },
  { name: 'Frontend Development & Architecture' },
  { name: 'Mentorship & Technology Education' },
];

interface PreviewSample {
  id: string;
  label: string;
  question: string;
  livePrompt: string;
  reply: string;
}

const PREVIEW_SAMPLES: readonly PreviewSample[] = [
  {
    id: 'who',
    label: 'Who is David Okereke Chidozie?',
    question: 'Who is David Okereke Chidozie?',
    livePrompt: 'Who is David Okereke Chidozie?',
    reply: `Hi! I'm **DavidOkereke AI**, representing **David Okereke Chidozie**.

- **CEO of Datamesolution Technologies**, focused on technology and digital services.
- **Software Developer & Educator** building practical digital solutions and supporting technology education.
- **Academic Background** — B.Tech in Computer Science from **FUTA** (Federal University of Technology, Akure), currently pursuing an **M.Tech in Information Technology**.

Feel free to ask about his journey, areas of interest, or how he approaches solving problems.`,
  },
  {
    id: 'projects',
    label: 'What projects has he worked on?',
    question: 'What projects has he worked on?',
    livePrompt: 'What projects has David Okereke worked on?',
    reply: `Here is an overview of David's projects and areas of work:

- **Datamesolution Technologies** — Technology and digital services.
- **UTME Assist** *(formerly Jambyte)* — Educational technology and JAMB preparation.
- **Datamesolution Finance** — Financial management technology.
- **BizMIO & Dwellingly** — Work in business management/operations and property technology.
- **FUTA M.Tech IT Research** — Ongoing postgraduate research in Information Technology.

Some initiatives are ongoing or evolving, and I can share verified details about any of them.`,
  },
  {
    id: 'collaborate',
    label: 'How can I collaborate with him?',
    question: 'How can I collaborate with him?',
    livePrompt: 'How can I collaborate with David Okereke?',
    reply: `David welcomes thoughtful conversations around:

1. **Software Development & Architecture** — Frontend engineering, web applications, and practical digital solutions.
2. **Technology & Business Initiatives** — Opportunities connected with *Datamesolution Technologies*.
3. **Mentorship & Technology Education** — Workshops, teaching, and community learning initiatives.

You can chat with me directly or send an inquiry inside the live chat space for David to review personally.`,
  },
];

const HERO_SPARKLES = [
  { top: '16%', left: '6%', size: 'w-1.5 h-1.5', color: 'bg-[#1D4ED8]/55 dark:bg-blue-400/75', dur: '4.4s', delay: '0s' },
  { top: '28%', left: '46%', size: 'w-1 h-1', color: 'bg-amber-500/70 dark:bg-amber-300/80', dur: '5.2s', delay: '-1.3s' },
  { top: '68%', left: '14%', size: 'w-1.5 h-1.5', color: 'bg-sky-500/50 dark:bg-sky-300/70', dur: '4.8s', delay: '-2.6s' },
  { top: '19%', right: '10%', size: 'w-2 h-2', color: 'bg-amber-400/60 dark:bg-amber-300/75', dur: '6.1s', delay: '-0.8s' },
  { top: '76%', right: '16%', size: 'w-1.5 h-1.5', color: 'bg-[#1D4ED8]/45 dark:bg-blue-400/70', dur: '5.5s', delay: '-3.1s' },
  { top: '52%', right: '4%', size: 'w-1 h-1', color: 'bg-sky-400/65 dark:bg-sky-300/75', dur: '4.1s', delay: '-1.9s' },
] as const;

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function LandingPage({
  theme,
  onToggleTheme,
  portfolioUrl,
  onOpenPublic,
  onOpenPrivate,
}: LandingPageProps) {
  const heroRef = useRef<HTMLElement>(null);
  const [activePreviewId, setActivePreviewId] = useState<string>(PREVIEW_SAMPLES[0].id);

  // Subtle scroll-linked parallax for hero avatar stage and backdrop glow
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const avatarScrollY = useTransform(scrollYProgress, [0, 1], [0, -42]);
  const copyScrollY = useTransform(scrollYProgress, [0, 1], [0, -16]);
  const auraScale = useTransform(scrollYProgress, [0, 1], [1, 1.16]);

  const activeSample =
    PREVIEW_SAMPLES.find((s) => s.id === activePreviewId) ?? PREVIEW_SAMPLES[0];

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#090B0E] text-[#111315] dark:text-[#E5E7EB] flex flex-col overflow-x-clip">
      <ScrollProgressBar />

      {/* Ornate Sticky Frosted Header with Discreet Owner Sign In */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/82 dark:bg-[#090B0E]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#111315] dark:text-white whitespace-nowrap shrink-0 group"
          >
            <span className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute -inset-1 rounded-full bg-gradient-to-tr from-[#1D4ED8]/45 via-sky-400/25 to-amber-400/45 blur-[5px] opacity-70 group-hover:opacity-100 transition-opacity"
              />
              <SafeImage
                src={PROJECT_IMAGES.davidPortrait}
                alt="David Okereke Chidozie"
                fallbackTitle="DO"
                className="relative w-7.5 h-7.5 rounded-full object-cover object-top border border-white/80 dark:border-slate-700 transition-transform duration-300 group-hover:scale-105"
              />
            </span>
            <span>DavidOkereke AI</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#preview"
              className="relative py-1 hover:text-[#111315] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-[#1D4ED8] after:to-amber-400 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Get to Know David
            </a>
            <button
              type="button"
              onClick={() => onOpenPublic()}
              className="relative py-1 hover:text-[#111315] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-[#1D4ED8] after:to-amber-400 after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Ask Twin
            </button>
          </nav>

          <button
            type="button"
            onClick={onOpenPrivate}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#111315] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer px-2.5 py-1.5 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/50"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Owner Sign In</span>
          </button>
        </div>
        <div className="hairline-gradient" aria-hidden="true" />
      </header>

      <main className="flex-1">
        {/* Lush Decorative Hero with Orbital Geometry, Aurora Layers & Bokeh */}
        <section
          ref={heroRef}
          className="relative overflow-hidden bg-studio-mesh"
        >
          {/* Layered radial dot studio grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-studio-grid opacity-70 dark:opacity-55"
            style={{
              maskImage:
                'radial-gradient(ellipse 80% 74% at 50% 45%, #000 22%, transparent 100%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 80% 74% at 50% 45%, #000 22%, transparent 100%)',
            }}
          />

          {/* Subtle oversized decorative concentric backdrop arcs */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 720"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-45 dark:opacity-35"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="heroBgArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.32" />
                <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx="880" cy="350" r="290" fill="none" stroke="url(#heroBgArc)" strokeWidth="1" strokeDasharray="8 12" />
            <circle cx="880" cy="350" r="410" fill="none" stroke="url(#heroBgArc)" strokeWidth="0.75" opacity="0.55" />
            <circle cx="880" cy="350" r="535" fill="none" stroke="url(#heroBgArc)" strokeWidth="0.6" strokeDasharray="2 16" opacity="0.4" />
          </svg>

          {/* Drifting multi-layer aurora glow pools */}
          <motion.div
            aria-hidden="true"
            style={{ scale: auraScale }}
            className="pointer-events-none absolute -top-32 left-[4%] w-[500px] h-[500px] rounded-full bg-[#1D4ED8]/15 dark:bg-[#1D4ED8]/22 blur-[125px] animate-aurora"
          />
          <motion.div
            aria-hidden="true"
            style={{ scale: auraScale }}
            className="pointer-events-none absolute top-[14%] right-[10%] w-[360px] h-[360px] rounded-full bg-sky-400/14 dark:bg-sky-400/14 blur-[110px] animate-aurora"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[-130px] right-[2%] w-[440px] h-[440px] rounded-full bg-amber-400/16 dark:bg-amber-500/16 blur-[120px] animate-aurora"
            style={{ animationDelay: '-6.5s' }}
          />

          {/* Delicate twinkling starlight sparkles */}
          {HERO_SPARKLES.map((s, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className={`hidden sm:block pointer-events-none absolute rounded-full animate-twinkle ${s.size} ${s.color}`}
              style={{
                top: s.top,
                left: 'left' in s ? s.left : undefined,
                right: 'right' in s ? s.right : undefined,
                ['--tw-dur' as string]: s.dur,
                ['--tw-delay' as string]: s.delay,
              }}
            />
          ))}

          <div className="relative max-w-6xl mx-auto px-6 py-16 sm:py-22 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
              {/* Left Copy Column */}
              <motion.div
                style={{ y: copyScrollY }}
                className="lg:col-span-7 flex flex-col items-start"
              >
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#1D4ED8]/20 dark:border-blue-400/25 bg-white/65 dark:bg-[#101725]/70 backdrop-blur-md text-xs font-semibold text-[#1D4ED8] dark:text-blue-300 shadow-[0_6px_18px_-12px_rgba(29,78,216,0.4)] mb-4"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                  <span>Hi, I&apos;m David&apos;s Digital Twin</span>
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.06, ease: EASE_OUT }}
                  className="text-[2.75rem] sm:text-5xl lg:text-[4rem] font-bold tracking-tight leading-[1.05] text-[#111315] dark:text-white"
                >
                  An intelligent{' '}
                  <span className="text-twin-gradient">extension of me.</span>
                </motion.h1>

                <motion.div
                  initial={{ opacity: 0, scaleX: 0 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  transition={{ duration: 0.65, delay: 0.14, ease: EASE_OUT }}
                  className="mt-5 h-[2px] w-24 origin-left rounded-full bg-gradient-to-r from-[#1D4ED8] via-sky-400 to-amber-400"
                  aria-hidden="true"
                />

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.18, ease: EASE_OUT }}
                  className="mt-5 max-w-lg text-base sm:text-[17.5px] leading-[1.7] text-slate-600 dark:text-slate-300 text-pretty"
                >
                  Warm, thoughtful, and grounded in verified knowledge. Ask me about David&apos;s background, work, projects, experience, or opportunities to collaborate.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.24, ease: EASE_OUT }}
                  className="mt-8 flex flex-wrap items-center gap-3.5"
                >
                  <motion.button
                    type="button"
                    whileHover={{ y: -2.5, scale: 1.01 }}
                    whileTap={{ scale: 0.975 }}
                    onClick={() => onOpenPublic()}
                    className="btn-shine relative overflow-hidden group inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] via-blue-600 to-[#1E40AF] hover:from-blue-700 hover:to-blue-800 rounded-xl shadow-[0_16px_38px_-10px_rgba(29,78,216,0.62)] ring-1 ring-white/15 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090B0E]"
                  >
                    <span className="relative z-10">Talk to My Digital Twin</span>
                    <ArrowRight
                      className="relative z-10 w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </motion.button>
                </motion.div>

                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.36 }}
                  className="mt-8 text-xs tracking-wide text-slate-500 dark:text-slate-400 text-balance"
                >
                  Understand me. Think with me.{' '}
                  <br className="sm:hidden" />
                  Work with me. Represent me.
                </motion.p>
              </motion.div>

              {/* Right Animated 3D MetaHuman Avatar Stage inside ornate halo */}
              <motion.div
                style={{ y: avatarScrollY }}
                initial={{ opacity: 0, scale: 0.92, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.1, ease: EASE_OUT }}
                className="lg:col-span-5 flex justify-center relative"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full bg-gradient-to-tr from-[#1D4ED8]/22 via-transparent to-amber-400/22 blur-2xl"
                />
                <TwinAvatarStage size="hero" state="idle" interactivePreview />
              </motion.div>
            </div>
          </div>
          <div className="hairline-gradient" aria-hidden="true" />
        </section>

        {/* Ornate Editorial Projects & Interests Marquee Ribbon */}
        <section
          aria-label="Projects and interests"
          className="marquee-wrapper relative bg-gradient-to-r from-[#F6F2EA] via-[#FFFDF9] to-[#F6F2EA] dark:from-[#0A0E16] dark:via-[#0F1523] dark:to-[#0A0E16] py-4 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#FAF8F5] dark:from-[#090B0E] to-transparent z-10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#FAF8F5] dark:from-[#090B0E] to-transparent z-10"
          />
          <div className="flex w-max animate-editorial-marquee">
            {[0, 1].map((dup) => (
              <div
                key={dup}
                aria-hidden={dup === 1}
                className="flex items-center gap-9 pr-9 text-xs font-medium tracking-wide whitespace-nowrap"
              >
                {MARQUEE_TOPICS.map((topic, idx) => (
                  <span key={`${dup}-${topic.name}`} className="inline-flex items-center gap-9">
                    <span>
                      <span className="font-semibold text-[#111315] dark:text-slate-100">
                        {topic.name}
                      </span>
                      {topic.description && (
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}— {topic.description}
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[9px] ${
                        idx % 2 === 0
                          ? 'text-[#1D4ED8] dark:text-blue-400'
                          : 'text-amber-500 dark:text-amber-400'
                      }`}
                      aria-hidden="true"
                    >
                      ◆
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
        <div className="hairline-gradient" aria-hidden="true" />

        {/* Decorated Interactive Preview Section — Get to Know David */}
        <section id="preview" className="relative overflow-hidden py-22 lg:py-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-diamond-grid opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-10 left-[8%] w-[440px] h-[300px] rounded-full bg-[#1D4ED8]/8 dark:bg-[#1D4ED8]/14 blur-[120px] animate-aurora"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 right-[8%] w-[380px] h-[280px] rounded-full bg-amber-400/9 dark:bg-amber-500/12 blur-[120px] animate-aurora"
            style={{ animationDelay: '-4.5s' }}
          />

          <div className="relative max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.55, ease: EASE_OUT }}
              className="lg:col-span-5"
            >
              <div className="mb-3 h-[2px] w-14 rounded-full bg-gradient-to-r from-[#1D4ED8] to-amber-400" aria-hidden="true" />
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#111315] dark:text-white">
                Get to Know David
              </h2>
              <p className="mt-3.5 text-sm sm:text-[15.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                Ask questions about David&apos;s background, education, projects, experience and interests. Explore his journey and discover how he approaches technology and problem-solving.
              </p>

              <div className="mt-8 space-y-3">
                {PREVIEW_SAMPLES.map((sample, idx) => {
                  const selected = sample.id === activePreviewId;
                  return (
                    <motion.button
                      key={sample.id}
                      type="button"
                      whileHover={{ x: 5 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => setActivePreviewId(sample.id)}
                      className={`group w-full flex items-center justify-between gap-3 px-4.5 py-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#1D4ED8]/55 dark:border-blue-400/55 bg-gradient-to-r from-blue-50/90 via-white to-amber-50/40 dark:from-[#121D35] dark:via-[#101829] dark:to-[#181B26] text-[#111315] dark:text-white shadow-[0_14px_30px_-18px_rgba(29,78,216,0.52)]'
                          : 'border-slate-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-[#0F131C]/82 backdrop-blur-sm text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8]/35 dark:hover:border-slate-700 hover:shadow-[0_10px_24px_-18px_rgba(15,23,42,0.2)]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-[11px] font-mono-nums font-semibold inline-flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'bg-[#1D4ED8] text-white shadow-[0_4px_12px_-4px_rgba(29,78,216,0.7)]'
                              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 group-hover:text-[#1D4ED8] dark:group-hover:text-blue-300'
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <span className="text-sm font-medium">{sample.label}</span>
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          selected
                            ? 'text-[#1D4ED8] dark:text-amber-400 translate-x-0.5'
                            : 'text-slate-400 group-hover:translate-x-0.5'
                        }`}
                        aria-hidden="true"
                      />
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>

            <div className="lg:col-span-7 relative">
              {/* Soft luminous decorative glow behind the preview card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-[28px] bg-gradient-to-tr from-[#1D4ED8]/14 via-sky-400/8 to-amber-400/14 blur-xl opacity-80"
              />
              <SpotlightCard
                hoverLift={false}
                spotlightColor="rgba(29, 78, 216, 0.16)"
                delay={0.08}
                className="panel-accent-top rounded-3xl border border-slate-200/90 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/94 backdrop-blur-xl shadow-[0_28px_70px_-30px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_80px_-30px_rgba(0,0,0,0.75)]"
              >
                {/* Ornate Mini Chat Header */}
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 bg-gradient-to-r from-[#FAF8F5]/80 via-white/50 to-amber-50/40 dark:from-[#0E1523]/90 dark:via-[#0F131C]/80 dark:to-[#181722]/70 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="relative flex">
                      <span
                        aria-hidden="true"
                        className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-[#1D4ED8] to-amber-400 opacity-75 blur-[2px]"
                      />
                      <SafeImage
                        src={PROJECT_IMAGES.davidPortrait}
                        alt="DavidOkereke AI"
                        fallbackTitle="DO"
                        className="relative w-9 h-9 rounded-full object-cover object-top border border-white dark:border-slate-800 shrink-0"
                      />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#111315] dark:text-white leading-tight">
                        DavidOkereke AI
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Preview response
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPublic(activeSample.livePrompt)}
                    className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8]/8 dark:bg-blue-400/10 text-xs font-semibold text-[#1D4ED8] dark:text-blue-300 hover:bg-[#1D4ED8]/14 dark:hover:bg-blue-400/18 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Continue in live chat</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {/* Animated Conversation Preview */}
                <div className="p-6 sm:p-7 min-h-[320px] flex flex-col justify-between gap-5">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeSample.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="space-y-4"
                    >
                      <div className="flex justify-end">
                        <div className="max-w-[85%] px-4.5 py-2.5 rounded-2xl rounded-br-md bg-gradient-to-r from-[#1D4ED8] to-blue-600 text-white text-sm leading-relaxed shadow-[0_10px_24px_-10px_rgba(29,78,216,0.58)]">
                          {activeSample.question}
                        </div>
                      </div>
                      <div className="flex justify-start">
                        <div className="max-w-[94%] px-5 py-4 rounded-2xl rounded-bl-md bg-gradient-to-br from-[#F7F3EC] to-[#FDFBF7] dark:from-[#141C2B] dark:to-[#101622] border border-slate-200/80 dark:border-slate-700/70 shadow-sm">
                          <MarkdownText content={activeSample.reply} />
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                      <span>Formatted answers · Read-aloud ready</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPublic(activeSample.livePrompt)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FAF8F5] dark:bg-[#141A26] border border-slate-200 dark:border-slate-700 text-[#111315] dark:text-slate-200 font-medium hover:border-[#1D4ED8]/50 hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Ask this live</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </SpotlightCard>
            </div>
          </div>
        </section>

        <div className="hairline-gradient" aria-hidden="true" />

        {/* Lush Decorative Closing CTA Band with Concentric Radar Rings */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#F4F1EA]/70 via-[#FAF6EE]/80 to-[#F4F1EA]/65 dark:from-[#0C1018]/95 dark:via-[#0F1626]/92 dark:to-[#090B0E]">
          {/* Decorative concentric orbital rings */}
          <svg
            aria-hidden="true"
            viewBox="0 0 900 420"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-40 dark:opacity-35"
            preserveAspectRatio="xMidYMid slice"
          >
            <circle cx="450" cy="210" r="145" fill="none" stroke="currentColor" className="text-[#1D4ED8]/25 dark:text-blue-400/25" strokeWidth="1" strokeDasharray="5 9" />
            <circle cx="450" cy="210" r="225" fill="none" stroke="currentColor" className="text-amber-500/22 dark:text-amber-400/22" strokeWidth="0.9" />
            <circle cx="450" cy="210" r="320" fill="none" stroke="currentColor" className="text-sky-500/18 dark:text-sky-400/18" strokeWidth="0.7" strokeDasharray="3 14" />
          </svg>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/4 w-[420px] h-[420px] rounded-full bg-[#1D4ED8]/13 dark:bg-[#1D4ED8]/20 blur-[115px] animate-aurora"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-1/4 w-[380px] h-[380px] rounded-full bg-amber-400/15 dark:bg-amber-500/14 blur-[115px] animate-aurora"
            style={{ animationDelay: '-4s' }}
          />

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.58, ease: EASE_OUT }}
            className="relative max-w-4xl mx-auto px-6 py-24 text-center"
          >
            <div className="relative mx-auto mb-5 w-14 h-14 flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-[#1D4ED8]/35 to-amber-400/35 blur-md"
              />
              <span className="relative w-14 h-14 rounded-2xl border border-[#1D4ED8]/25 dark:border-blue-400/30 bg-white/90 dark:bg-[#12192A]/90 flex items-center justify-center shadow-lg">
                <Brain
                  className="w-7 h-7 text-[#1D4ED8] dark:text-blue-400"
                  aria-hidden="true"
                />
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-[#111315] dark:text-white">
              Have a question for David or want to{' '}
              <span className="text-twin-gradient">collaborate?</span>
            </h2>
            <p className="mt-3.5 max-w-xl mx-auto text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Start a friendly conversation anytime, hear answers read aloud, or send an inquiry straight to David&apos;s inbox.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <motion.button
                type="button"
                whileHover={{ y: -2.5, scale: 1.01 }}
                whileTap={{ scale: 0.975 }}
                onClick={() => onOpenPublic()}
                className="btn-shine relative overflow-hidden group inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] via-blue-600 to-[#1E40AF] rounded-xl shadow-[0_16px_38px_-10px_rgba(29,78,216,0.6)] ring-1 ring-white/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="relative z-10">Talk to My Digital Twin</span>
                <ArrowRight
                  className="relative z-10 w-4 h-4 transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </motion.button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Quiet Minimal Footer with Luminous Gradient Top Hairline */}
      <div className="hairline-gradient" aria-hidden="true" />
      <footer className="bg-[#FAF8F5] dark:bg-[#090B0E]">
        <div className="max-w-6xl mx-auto px-6 py-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-sm font-semibold text-[#111315] dark:text-white">
              DavidOkereke AI
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              AI digital representation of David Okereke Chidozie — not a replacement for human judgment.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
            <a
              href={portfolioUrl || PORTFOLIO_LINKS.portfolioRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#111315] dark:hover:text-white transition-colors"
            >
              <span>Portfolio</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
            <a
              href={PORTFOLIO_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#111315] dark:hover:text-white transition-colors"
            >
              GitHub
            </a>
            <a
              href={PORTFOLIO_LINKS.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#111315] dark:hover:text-white transition-colors"
            >
              LinkedIn
            </a>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </footer>
    </div>
  );
}
