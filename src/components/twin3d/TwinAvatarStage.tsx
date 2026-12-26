import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { PROJECT_IMAGES } from '../../shared/constants';
import { loadVoicePrefs, speakWithTwinVoice, stopTwinVoice } from '../../utils/voice-prefs';

export type TwinVisualState = 'idle' | 'thinking' | 'speaking';

interface TwinAvatarStageProps {
  state?: TwinVisualState;
  size?: 'hero' | 'compact';
  showCaption?: boolean;
  interactivePreview?: boolean;
  className?: string;
}

const WAVE_DELAYS = [0, 0.14, 0.28, 0.08, 0.22, 0.36, 0.16];
const WAVE_HEIGHTS = ['h-3', 'h-5', 'h-4', 'h-6', 'h-4', 'h-5', 'h-3'];

const AMBIENT_PARTICLES = [
  { top: '14%', left: '8%', size: 'w-1.5 h-1.5', color: 'bg-amber-400/75', drift: '-10px', dur: '7.4s', delay: '0s' },
  { top: '76%', left: '6%', size: 'w-1 h-1', color: 'bg-blue-400/70', drift: '14px', dur: '8.8s', delay: '-2.1s' },
  { top: '24%', right: '5%', size: 'w-1.5 h-1.5', color: 'bg-sky-400/75', drift: '12px', dur: '6.9s', delay: '-1.2s' },
  { top: '68%', right: '9%', size: 'w-1 h-1', color: 'bg-amber-300/70', drift: '-12px', dur: '9.2s', delay: '-3.6s' },
  { top: '44%', left: '1%', size: 'w-1 h-1', color: 'bg-blue-300/65', drift: '8px', dur: '8.1s', delay: '-4.4s' },
  { top: '8%', right: '22%', size: 'w-1 h-1', color: 'bg-blue-400/60', drift: '-8px', dur: '7.8s', delay: '-2.8s' },
  { top: '88%', left: '26%', size: 'w-1.5 h-1.5', color: 'bg-sky-300/65', drift: '10px', dur: '8.5s', delay: '-5.1s' },
  { top: '48%', right: '2%', size: 'w-1 h-1', color: 'bg-amber-400/65', drift: '-14px', dur: '7.2s', delay: '-0.8s' },
] as const;

/**
 * Animated MetaHuman-grade 3D virtual avatar stage with spring-physics
 * pointer tilt, dynamic specular light sweep, dual cobalt/amber orbital arcs,
 * delicate floating particles, breathing halo, autonomous breathing & speaking
 * nod motion, live waveform equalizer, and customizable voice-motion preview.
 */
export function TwinAvatarStage({
  state = 'idle',
  size = 'hero',
  showCaption = false,
  interactivePreview = false,
  className = '',
}: TwinAvatarStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [previewSpeaking, setPreviewSpeaking] = useState(false);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Spring-driven pointer parallax for buttery 60fps 3D tilt
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, { stiffness: 150, damping: 18, mass: 0.6 });
  const smoothY = useSpring(rawY, { stiffness: 150, damping: 18, mass: 0.6 });

  const rotateY = useTransform(smoothX, [-1, 1], [-10, 10]);
  const rotateX = useTransform(smoothY, [-1, 1], [8, -8]);
  const imgShiftX = useTransform(smoothX, [-1, 1], [-6, 6]);
  const imgShiftY = useTransform(smoothY, [-1, 1], [-5, 5]);
  const glareX = useTransform(smoothX, [-1, 1], ['20%', '80%']);
  const glareY = useTransform(smoothY, [-1, 1], ['15%', '75%']);

  const glareBg = useTransform(
    [glareX, glareY],
    ([gx, gy]) =>
      `radial-gradient(circle at ${gx} ${gy}, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 58%)`
  );

  const effectiveState: TwinVisualState = previewSpeaking ? 'speaking' : state;

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
      stopTwinVoice();
    };
  }, []);

  const stopPreview = () => {
    setPreviewSpeaking(false);
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    stopTwinVoice();
  };

  const togglePreview = () => {
    if (previewSpeaking) {
      stopPreview();
      return;
    }

    setPreviewSpeaking(true);
    const prefs = loadVoicePrefs();
    const { started } = speakWithTwinVoice(prefs.greetingText, {
      onRealEnd: () => stopPreview(),
    });

    // Guaranteed visual speaking animation window even if speechSynthesis is silent
    previewTimerRef.current = setTimeout(
      () => stopPreview(),
      started ? 6800 : 4800
    );
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const py = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, px)));
    rawY.set(Math.max(-1, Math.min(1, py)));
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const sizeClass =
    size === 'hero'
      ? 'w-[290px] h-[290px] sm:w-[370px] sm:h-[370px] lg:w-[400px] lg:h-[400px]'
      : 'w-[205px] h-[205px] sm:w-[225px] sm:h-[225px] mx-auto';

  const statusLabel =
    effectiveState === 'thinking'
      ? 'Thinking through context...'
      : effectiveState === 'speaking'
        ? 'Speaking...'
        : 'Ready to converse';

  const borderStyle =
    effectiveState === 'speaking'
      ? 'border-[#3B82F6]/85 shadow-[0_0_80px_-10px_rgba(29,78,216,0.65)]'
      : effectiveState === 'thinking'
        ? 'border-indigo-400/80 shadow-[0_0_70px_-12px_rgba(99,102,241,0.58)]'
        : 'border-slate-300/80 dark:border-slate-700/80 shadow-[0_28px_70px_-24px_rgba(9,11,14,0.65)]';

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative flex flex-col items-center justify-center ${className}`}
      style={{ perspective: '1100px' }}
    >
      <div className={`relative ${sizeClass} flex items-center justify-center`}>
        {/* Delicate floating luminous particles around the hero orb */}
        {size === 'hero' &&
          AMBIENT_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className={`pointer-events-none absolute rounded-full blur-[0.5px] animate-particle ${p.size} ${p.color}`}
              style={{
                top: p.top,
                left: 'left' in p ? p.left : undefined,
                right: 'right' in p ? p.right : undefined,
                ['--drift-x' as string]: p.drift,
                ['--dur' as string]: p.dur,
                ['--delay' as string]: p.delay,
              }}
            />
          ))}

        {/* Gentle breathing outer concentric halo */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[-22px] rounded-full border ${
            effectiveState === 'speaking'
              ? 'border-blue-400/35 dark:border-blue-400/30'
              : 'border-slate-300/45 dark:border-slate-700/40'
          } animate-halo-breathe`}
        />

        {/* Warm amber + electric cobalt ambient aura matching David's MetaHuman lighting */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -left-4 top-6 w-3/5 h-3/5 rounded-full blur-3xl transition-opacity duration-500 ${
            effectiveState === 'speaking'
              ? 'bg-amber-500/28 opacity-95'
              : 'bg-amber-500/20 opacity-70'
          } animate-aurora`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-4 bottom-4 w-2/3 h-2/3 rounded-full blur-3xl transition-opacity duration-500 ${
            effectiveState === 'speaking'
              ? 'bg-[#1D4ED8]/48 opacity-100'
              : effectiveState === 'thinking'
                ? 'bg-indigo-500/42 opacity-95'
                : 'bg-[#1D4ED8]/30 opacity-82'
          } animate-aurora`}
          style={{ animationDelay: '-5s' }}
        />

        {/* Subtle outer orbital arc (cobalt + amber precision ring) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 200"
          className={`pointer-events-none absolute inset-[-14px] w-[calc(100%+28px)] h-[calc(100%+28px)] ${
            effectiveState === 'thinking' || effectiveState === 'speaking'
              ? 'animate-twin-orbit-fast opacity-90'
              : 'animate-twin-orbit opacity-55 dark:opacity-65'
          }`}
        >
          <defs>
            <linearGradient id="twinArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#60A5FA" stopOpacity="0.2" />
              <stop offset="80%" stopColor="#F59E0B" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle
            cx="100"
            cy="100"
            r="97"
            fill="none"
            stroke="url(#twinArcGrad)"
            strokeWidth={effectiveState === 'idle' ? '1.1' : '1.8'}
            strokeDasharray="135 90 60 110"
            strokeLinecap="round"
          />
        </svg>

        {/* Counter-rotating ultra-fine inner dashed ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-[-6px] w-[calc(100%+12px)] h-[calc(100%+12px)] animate-twin-orbit-reverse opacity-35 dark:opacity-45"
        >
          <circle
            cx="100"
            cy="100"
            r="98"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="0.7"
            strokeDasharray="4 10"
          />
        </svg>

        {/* Expanding concentric acoustic pulse when speaking */}
        {effectiveState === 'speaking' && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[-12px] rounded-full border border-blue-400/50 animate-ping"
              style={{ animationDuration: '1.8s' }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[-4px] rounded-full border border-amber-400/40 animate-ping"
              style={{ animationDuration: '2.4s', animationDelay: '0.4s' }}
            />
          </>
        )}

        {/* Spring-tilted 3D portrait frame */}
        <motion.div
          style={{
            rotateX,
            rotateY,
            transformStyle: 'preserve-3d',
          }}
          className={`relative w-full h-full rounded-full overflow-hidden border-2 bg-[#090B0E] transition-[box-shadow,border-color] duration-300 ${borderStyle}`}
        >
          {/* Living parallax + breathing/speaking nod image layer */}
          <motion.div
            style={{ x: imgShiftX, y: imgShiftY }}
            className="w-full h-full"
          >
            <img
              src={PROJECT_IMAGES.davidPortrait}
              alt="Photorealistic 3D digital twin avatar of David Okereke Chidozie"
              className={`w-full h-full object-cover object-top select-none will-change-transform ${
                effectiveState === 'speaking'
                  ? 'animate-twin-speak'
                  : 'animate-twin-breath'
              }`}
              draggable={false}
            />
          </motion.div>

          {/* Subtle dynamic cursor-tracking specular glass sheen */}
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            className="pointer-events-none absolute inset-0 rounded-full opacity-70 mix-blend-soft-light"
          />

          {/* Clean soft bottom vignette for depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15 bg-gradient-to-t from-[#090B0E]/35 via-transparent to-transparent"
          />
        </motion.div>
      </div>

      {/* Live animated waveform visualizer when speaking or thinking */}
      {(effectiveState === 'speaking' || effectiveState === 'thinking') && (
        <div
          aria-hidden="true"
          className="mt-4 h-6 flex items-center justify-center gap-1"
        >
          {WAVE_DELAYS.map((delay, idx) => (
            <span
              key={idx}
              className={`w-1 rounded-full origin-center ${WAVE_HEIGHTS[idx]} ${
                effectiveState === 'speaking'
                  ? 'bg-[#1D4ED8] dark:bg-blue-400'
                  : 'bg-indigo-400/80'
              }`}
              style={{
                animation: `twinWaveBar ${
                  effectiveState === 'speaking' ? '0.68s' : '1.15s'
                } ease-in-out ${delay}s infinite`,
              }}
            />
          ))}
        </div>
      )}

      {showCaption && (
        <p
          className={`${
            effectiveState === 'speaking' || effectiveState === 'thinking'
              ? 'mt-1.5'
              : 'mt-4'
          } text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400 transition-colors`}
        >
          {statusLabel}
        </p>
      )}

      {interactivePreview && (
        <button
          type="button"
          onClick={togglePreview}
          className={`${
            effectiveState === 'speaking' ? 'mt-2' : 'mt-5'
          } inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300/90 dark:border-slate-700/90 bg-white/80 dark:bg-[#11151E]/80 backdrop-blur-sm text-[#111315] dark:text-slate-200 hover:border-[#1D4ED8]/60 hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap`}
        >
          {previewSpeaking ? (
            <>
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stop animation &amp; voice</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Animate &amp; hear greeting</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
