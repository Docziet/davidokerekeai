import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch } from './lib/firebase';
import { buildApiUrl } from './lib/api';
import { LandingPage, type PublicProjectSummary } from './components/LandingPage';
import { PublicTwinView } from './components/PublicTwinView';
import { AuthGate } from './components/AuthGate';
import { PrivateWorkspace, type WorkspaceSection } from './components/workspace/PrivateWorkspace';

type RouteState =
  | { view: 'landing' }
  | { view: 'public'; initialQuestion?: string }
  | { view: 'auth' }
  | { view: 'workspace'; section: WorkspaceSection };

function parseLocation(): RouteState {
  const path = window.location.pathname;
  if (path.startsWith('/public')) return { view: 'public' };
  if (path.startsWith('/auth')) return { view: 'auth' };
  if (path.startsWith('/workspace')) {
    const seg = path.split('/')[2] as WorkspaceSection | undefined;
    const valid: WorkspaceSection[] = [
      'dashboard',
      'chat',
      'knowledge',
      'memory',
      'projects',
      'approvals',
      'history',
      'profile',
      'settings',
    ];
    return { view: 'workspace', section: seg && valid.includes(seg) ? seg : 'dashboard' };
  }
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('davidokereke-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage failures
    }
    return 'dark';
  });

  const [projects, setProjects] = useState<PublicProjectSummary[]>([]);
  const [portfolioUrl, setPortfolioUrl] = useState<string>('');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [ownerChecked, setOwnerChecked] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('davidokereke-theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    fetch(buildApiUrl('/api/public/profile'))
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.projects)) setProjects(data.projects);
        if (data.profile?.portfolioUrl) setPortfolioUrl(data.profile.portfolioUrl);
      })
      .catch(() => {
        // Non-fatal on landing page; static fallback data renders cleanly
      });
  }, []);

  const verifyOwnerRole = useCallback(async (user: User | null) => {
    if (!user) {
      setIsOwner(false);
      setOwnerChecked(true);
      return;
    }
    try {
      const res = await authFetch('/api/auth/me');
      if (!res.ok) {
        setIsOwner(false);
      } else {
        const json = (await res.json()) as { user?: { isOwner?: boolean } };
        setIsOwner(Boolean(json.user?.isOwner));
      }
    } catch {
      setIsOwner(false);
    } finally {
      setOwnerChecked(true);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setOwnerChecked(false);
      void verifyOwnerRole(user);
    });
    return () => unsub();
  }, [verifyOwnerRole]);

  const navigate = (next: RouteState) => {
    let url = '/';
    if (next.view === 'public') url = '/public';
    if (next.view === 'auth') url = '/auth';
    if (next.view === 'workspace') url = `/workspace/${next.section}`;
    if (window.location.pathname !== url) {
      window.history.pushState({}, '', url);
    }
    setRoute(next);
    window.scrollTo({ top: 0 });
  };

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const renderView = () => {
    if (route.view === 'public') {
      return {
        key: 'public',
        node: (
          <PublicTwinView
            theme={theme}
            onToggleTheme={toggleTheme}
            initialQuestion={route.initialQuestion}
            onBackHome={() => navigate({ view: 'landing' })}
            onOpenPrivate={() => navigate({ view: 'workspace', section: 'dashboard' })}
          />
        ),
      };
    }

    if (route.view === 'auth' || route.view === 'workspace') {
      if (!authReady || (firebaseUser && !ownerChecked)) {
        return {
          key: 'verifying',
          node: (
            <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#090B0E] text-slate-500 flex items-center justify-center text-sm">
              Verifying session...
            </div>
          ),
        };
      }

      if (!firebaseUser || !isOwner) {
        return {
          key: 'auth',
          node: (
            <AuthGate
              theme={theme}
              onToggleTheme={toggleTheme}
              signedInEmail={firebaseUser?.email}
              accessDenied={Boolean(firebaseUser && !isOwner)}
              onAuthenticated={() => {
                setOwnerChecked(false);
                void verifyOwnerRole(auth.currentUser).then(() => {
                  navigate({ view: 'workspace', section: 'dashboard' });
                });
              }}
              onBackHome={() => navigate({ view: 'landing' })}
              onOpenPublic={() => navigate({ view: 'public' })}
            />
          ),
        };
      }

      const section = route.view === 'workspace' ? route.section : 'dashboard';
      return {
        key: 'workspace',
        node: (
          <PrivateWorkspace
            theme={theme}
            onToggleTheme={toggleTheme}
            section={section}
            onSelectSection={(sec) => navigate({ view: 'workspace', section: sec })}
            onOpenPublic={() => navigate({ view: 'public' })}
            onBackHome={() => navigate({ view: 'landing' })}
            onAccessDenied={() => {
              setIsOwner(false);
              navigate({ view: 'auth' });
            }}
          />
        ),
      };
    }

    return {
      key: 'landing',
      node: (
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          projects={projects}
          portfolioUrl={portfolioUrl}
          onOpenPublic={(initialQuestion) => navigate({ view: 'public', initialQuestion })}
          onOpenPrivate={() => navigate({ view: 'workspace', section: 'dashboard' })}
        />
      ),
    };
  };

  const active = renderView();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={active.key}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        {active.node}
      </motion.div>
    </AnimatePresence>
  );
}
