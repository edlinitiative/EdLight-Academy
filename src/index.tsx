import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './mobile-fixes.css';
import './mobile-first.css';
import './mobile-premium.css';
// The "Boards" design system, loaded last on purpose (see its header).
import './styles/boards.css';
import { initI18n } from './utils/i18n';
import useStore from './contexts/store';
import { registerServiceWorker } from './utils/registerServiceWorker';
import { initTelemetry } from './utils/telemetry';
import { preloadHome } from './components/HomeRoute';

function getDefaultStudentName(language) {
  return language === 'ht' ? 'Elèv' : 'Élève';
}

const initViewportHeightVar = () => {
  const root = document.documentElement;
  let rafId = null;

  const update = () => {
    const height = window.visualViewport?.height ?? window.innerHeight;
    root.style.setProperty('--vvh', `${height * 0.01}px`);
  };

  const schedule = () => {
    if (rafId != null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      update();
    });
  };

  update();

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule, { passive: true });
    window.visualViewport.addEventListener('scroll', schedule, { passive: true });
  }
};

// Keep iOS Safari viewport/keyboard quirks from breaking vh-based layouts.
initViewportHeightVar();

// Install global error/observability hooks as early as possible.
initTelemetry();

// Low-data / slow-connection awareness. When the user has Data Saver enabled
// (or is on a 2G-class connection), we flag the document so CSS can drop
// decorative gradients/animations and defer non-essential media — important
// for EdLight's low-bandwidth audience.
const initConnectionAwareness = () => {
  const nav = navigator as any;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  if (!conn) return;
  const apply = () => {
    const root = document.documentElement;
    const slow = /(^|-)2g$/.test(conn.effectiveType || '');
    root.toggleAttribute('data-save-data', !!conn.saveData);
    root.toggleAttribute('data-slow-network', slow);
  };
  apply();
  conn.addEventListener?.('change', apply);
};
initConnectionAwareness();

// Initialize internationalization
initI18n();

// Create root and render app
const root = ReactDOM.createRoot(document.getElementById('root'));
const renderApp = () => root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// "/" ships the landing page prerendered (scripts/prerender_routes.mjs), and
// the inline script in its head marks the document `pr-skip` whenever this
// visitor will not see it (another route, a signed-in learner, Kreyòl). When
// it is on screen, wait for the Home chunk (preloaded by the same HTML) so the
// first commit replaces it with the same page rather than a loading spinner.
// Failure to load just renders as before: HomeRoute's lazy import retries.
const showsPrerenderedHome =
  window.location.pathname === '/' &&
  !document.documentElement.classList.contains('pr-skip') &&
  !!document.querySelector('#root > .pr-home');
if (showsPrerenderedHome) {
  preloadHome().catch(() => {}).then(renderApp);
} else {
  renderApp();
}

// Ensure store marks as hydrated and syncs isAuthenticated from persisted user on boot
setTimeout(() => {
  const state = useStore.getState();
  if (state.language === 'en') {
    useStore.setState({ language: 'fr' });
  }
  if (!state.hydrated) {
    useStore.setState({ hydrated: true, isAuthenticated: !!state.user });
  } else if (state.isAuthenticated !== !!state.user) {
    useStore.setState({ isAuthenticated: !!state.user });
  }
}, 0);

// Sync Firebase auth state to app store.
// Firebase (~600 KB) is imported DYNAMICALLY and scheduled AFTER first paint so
// it never blocks initial render. The persisted user from the store already
// drives the UI immediately, so there is no logged-out flash; Firebase simply
// confirms/refreshes the session in the background.
function bootstrapFirebaseAuth() {
  import('./services/firebase')
    .then(({ onAuthStateChange, upsertUserDocument }) => {
      let firstCallback = true;
      onAuthStateChange(async (user) => {
        const { setUser, setAuthConfirmed, logout } = useStore.getState();
        if (user) {
          // Update last_seen in Firestore on session restore. NOT awaited: a
          // Firestore write only resolves on server ack, so offline (installed
          // PWA opened without signal) the await never returned, setUser /
          // setAuthConfirmed never ran and "/" spun forever (P0 validation).
          upsertUserDocument(user, false).catch((error) => {
            console.error('Failed to update user document:', error);
          });

          setUser({
            uid: user.uid,
            name: user.displayName || getDefaultStudentName(useStore.getState().language),
            email: user.email || '',
            picture: user.photoURL || '',
          });
          // Replay writes a failed request left queued: leaderboard awards
          // (D-3), mastery and study-plan transactions (L-9, P-4). The two
          // services register their replay handlers when loaded.
          Promise.all([
            import('./services/writeOutbox'),
            import('./services/masteryService'),
            import('./services/studyPlanService'),
          ])
            .then(([{ drainWriteOutbox }]) => drainWriteOutbox(user.uid))
            .catch(() => {});
        } else {
          logout();
        }
        // Mark auth as confirmed after first callback so stale persisted
        // isAuthenticated is no longer trusted before Firebase has spoken.
        if (firstCallback) {
          firstCallback = false;
          setAuthConfirmed();
        }
      });
    })
    .catch((error) => {
      console.error('Failed to initialize Firebase auth:', error);
      // The Firebase chunk could not load (offline PWA with an uncached chunk,
      // stale deploy). Without this, a persisted signed-in student sat on "/"
      // behind HomeRoute's spinner forever. The persisted user drives the UI;
      // pages that need the network show their own offline/error states.
      useStore.getState().setAuthConfirmed();
    });
  // Bounded wait: if Firebase has not answered at all after AUTH_CONFIRM_MAX_MS
  // (a hung chunk request on "lie-fi"), stop holding the UI. A later answer
  // still applies (sign-out included) through the listener above.
  setTimeout(() => {
    if (!useStore.getState().authConfirmed) useStore.getState().setAuthConfirmed();
  }, AUTH_CONFIRM_MAX_MS);
}

/** Longest the signed-in "/" waits on Firebase before rendering from the persisted session. */
const AUTH_CONFIRM_MAX_MS = 8000;

// Defer to browser idle time (with a safety timeout) so the SDK downloads
// without competing with the first meaningful paint.
if (typeof window !== 'undefined') {
  const w = window as any;
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(bootstrapFirebaseAuth, { timeout: 3000 });
  } else {
    setTimeout(bootstrapFirebaseAuth, 1);
  }
}

// Register the PWA service worker (production only, after window load).
registerServiceWorker();

// Global safety net for stale deploys.
// If any dynamic import slips past lazyWithRetry (e.g. a prefetch or a chunk
// requested outside the router) and fails because its hashed file was removed
// by a newer deploy, force a single guarded reload to pull the fresh shell.
if (typeof window !== 'undefined') {
  const RELOAD_KEY = 'edlight:chunk-reload-ts';
  const looksLikeStaleChunk = (message: string) =>
    /ChunkLoadError|Loading chunk \d+ failed|error loading dynamically imported module|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
      message,
    );

  const reloadOnce = () => {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (!last || Date.now() - last > 10_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch {
      /* sessionStorage unavailable — skip to avoid reload loops */
    }
  };

  window.addEventListener('error', (event) => {
    const msg = event?.message || (event?.error && String(event.error)) || '';
    if (looksLikeStaleChunk(msg)) reloadOnce();
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason: any = event?.reason;
    const msg = (reason && (reason.message || String(reason))) || '';
    if (looksLikeStaleChunk(msg)) reloadOnce();
  });
}