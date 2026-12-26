import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, LogOut, ShieldAlert, Sparkles } from 'lucide-react';
import { signInWithGoogle, logOut } from '../lib/firebase';
import { SafeImage } from './ui/SafeImage';
import { SpotlightCard } from './ui/SpotlightCard';
import { ThemeToggle } from './ui/ThemeToggle';
import { PROJECT_IMAGES } from '../shared/constants';

interface AuthGateProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  signedInEmail?: string | null;
  accessDenied?: boolean;
  onAuthenticated: () => void;
  onBackHome: () => void;
  onOpenPublic: () => void;
}

export function AuthGate({
  theme,
  onToggleTheme,
  signedInEmail,
  accessDenied,
  onAuthenticated,
  onBackHome,
  onOpenPublic,
}: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in could not complete. Please allow popups and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#090B0E] bg-studio-mesh text-[#111315] dark:text-[#E5E7EB] flex flex-col relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-studio-grid opacity-55"
        style={{
          maskImage: 'radial-gradient(ellipse 68% 68% at 50% 48%, #000 18%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 68% 68% at 50% 48%, #000 18%, transparent 100%)',
        }}
      />

      {/* Concentric decorative orbital rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 800"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[780px] opacity-40 dark:opacity-30"
      >
        <circle cx="400" cy="400" r="260" fill="none" stroke="currentColor" className="text-[#1D4ED8]/30 dark:text-blue-400/25" strokeWidth="1" strokeDasharray="6 10" />
        <circle cx="400" cy="400" r="340" fill="none" stroke="currentColor" className="text-amber-500/22 dark:text-amber-400/20" strokeWidth="0.8" />
      </svg>

      {/* Ambient aurora glow pools */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 w-[480px] h-[480px] rounded-full bg-[#1D4ED8]/15 dark:bg-[#1D4ED8]/20 blur-[125px] animate-aurora"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 w-[460px] h-[460px] rounded-full bg-amber-400/15 dark:bg-amber-500/15 blur-[125px] animate-aurora"
        style={{ animationDelay: '-4s' }}
      />

      <header className="relative z-10 bg-[#FAF8F5]/82 dark:bg-[#090B0E]/80 backdrop-blur-xl">
        <div className="px-6 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 hover:text-[#111315] dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to DavidOkereke AI</span>
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
        <div className="hairline-gradient" aria-hidden="true" />
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-16">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-[32px] bg-gradient-to-tr from-[#1D4ED8]/18 via-sky-400/10 to-amber-400/18 blur-xl opacity-85"
          />
          <SpotlightCard
            hoverLift={false}
            spotlightColor="rgba(29, 78, 216, 0.16)"
            className="panel-accent-top w-full p-8 sm:p-9 rounded-3xl border border-slate-200/85 dark:border-slate-700/75 bg-white/95 dark:bg-[#0F131C]/94 backdrop-blur-xl shadow-[0_28px_70px_-28px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_80px_-28px_rgba(0,0,0,0.72)]"
          >
            <div className="mb-6 flex items-center gap-4">
              {accessDenied ? (
                <div className="w-13 h-13 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-center justify-center shadow-sm">
                  <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400" aria-hidden="true" />
                </div>
              ) : (
                <span className="relative flex shrink-0">
                  <span
                    aria-hidden="true"
                    className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-[#1D4ED8]/55 to-amber-400/50 blur-[6px] opacity-75"
                  />
                  <SafeImage
                    src={PROJECT_IMAGES.davidPortrait}
                    alt="David Okereke Chidozie"
                    fallbackTitle="DO"
                    className="relative w-13 h-13 rounded-2xl object-cover object-top border border-white dark:border-slate-700 shadow-md"
                  />
                </span>
              )}
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400">
                  <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                  <span>DavidOkereke AI</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Owner-only private environment
                </p>
              </div>
            </div>

            {accessDenied ? (
              <>
                <h1 className="text-2xl font-bold tracking-tight">Access restricted</h1>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  You are signed in as{' '}
                  <span className="font-medium text-[#111315] dark:text-white">
                    {signedInEmail}
                  </span>
                  , which does not have owner permissions for David&apos;s private digital twin workspace.
                </p>
                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    onClick={onOpenPublic}
                    className="btn-shine relative overflow-hidden w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] to-blue-600 rounded-xl shadow-[0_12px_28px_-10px_rgba(29,78,216,0.55)] cursor-pointer"
                  >
                    <span className="relative z-10">Open Public Representative</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void logOut()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-2xl sm:text-[1.7rem] font-bold tracking-tight">
                  Private <span className="text-twin-gradient">Digital Twin</span>
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Sign in with the authorized owner Google account to train your twin, manage memories and documents, track tasks, and review approvals.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1.5 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={loading}
                    onClick={() => void handleSignIn()}
                    className="btn-shine relative overflow-hidden w-full py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#1D4ED8] via-blue-600 to-[#1E40AF] rounded-xl shadow-[0_14px_32px_-10px_rgba(29,78,216,0.62)] ring-1 ring-white/15 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <span className="relative z-10">
                      {loading ? 'Signing in...' : 'Sign in with Google'}
                    </span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={onOpenPublic}
                    className="w-full py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700/90 bg-[#FAF8F5]/75 dark:bg-[#141A26]/75 hover:border-[#1D4ED8]/45 rounded-xl transition-colors cursor-pointer"
                  >
                    Visit Public Representative instead
                  </button>
                </div>

                <p className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                  Authentication is verified cryptographically on the server using Firebase Admin ID tokens.
                </p>
              </>
            )}
          </SpotlightCard>
        </motion.div>
      </main>
    </div>
  );
}
