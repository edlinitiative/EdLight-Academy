import React, { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import BottomNav from './BottomNav';
import NetworkStatus from './NetworkStatus';
import RouteMeta from './RouteMeta';
import { RouteErrorBoundary } from './ErrorBoundary';
import { AuthModal } from './Auth';
import { StreakMilestoneModal } from './Streak';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { useNotificationRuntime } from '../hooks/useNotificationRuntime';
import useStore from '../contexts/store';
import { useLanguage } from '../hooks/useTracking';
import { SandraWidget } from './SandraWidget';
import SearchOverlay from './SearchOverlay';
import DownloadAppBanner from './DownloadAppBanner';
import '../styles/arenaNight.css';

// Notification panel is only shown on demand — keep it (and its Firebase use)
// out of the initial shell bundle.
const NotificationCenter = lazyWithRetry(() => import('./NotificationCenter'));
// Same for the first-minute modal: it only ever shows to a signed-in student,
// and its school/trivia services import Firestore, which kept the whole SDK in
// the bundle every visitor downloads before the first paint.
const WelcomeGradeModal = lazyWithRetry(() => import('./WelcomeGradeModal'));

export function Layout() {
  const { isAuthenticated, showAuthModal, toggleAuthModal, language, theme, showNotifications, setShowNotifications, focusMode } = useStore();
  const { t } = useTranslation();
  const isCreole = language === 'ht';
  // Keeps the i18next strings (sign-in dialog, menus) in step with the switch.
  useLanguage();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();

  // Start reminder scheduling / push sync once a user is signed in.
  useNotificationRuntime();

  // Focused, app-like flows that should shed the global chrome (bottom tab bar
  // + footer) so the task owns the screen:
  //   • Taking an exam:  /exams/:level/:examId  (but NOT the .../results page)
  // The exam-taking flow goes fully immersive (the global navbar is hidden too,
  // since the exam has its own sticky top bar with a back button).
  //
  // A course LESSON is also immersive, but the same /courses/:id route first
  // shows a (non-immersive) overview, so that screen drives focus mode itself
  // via the `focusMode` store flag rather than this URL test.
  // Only the actual paper is immersive; the exam OVERVIEW page (same URL
  // minus /take) keeps the normal chrome.
  const isExamTaking = /^\/exams\/[^/]+\/[^/]+\/take$/.test(pathname);
  // Trivia is a single-route, app-like game flow (landing -> round picker ->
  // quiz -> results). It keeps the bottom tab bar for navigation, but the
  // marketing footer (Contact/Confidentialité/Conditions) is out of place in a
  // game screen, so we drop it here.
  const isTrivia = pathname === '/jeux' || pathname.startsWith('/jeux/') || pathname === '/trivia';
  const isImmersive = isExamTaking;
  // `focusMode` is a transient store flag set by phase-based flows (via the
  // useFocusMode hook) that can't be detected from the URL alone — e.g. an
  // active trivia round (screen === 'play'), a live practice question on
  // /quizzes, or a course lesson (vs its overview). It drops the bottom tab bar
  // + footer for the same "maximum focus" effect as the route-based flow above.
  const isFocused = isExamTaking || focusMode;

  const shellClassName = [
    'app-shell',
    isImmersive ? 'app-shell--immersive' : '',
    isFocused ? 'app-shell--focused' : '',
  ]
    .filter(Boolean)
    .join(' ');

  // The Arène used to force the dark theme on every competitive screen. Since
  // the Boards redesign (2026-12-27) it is part of the same light family and
  // follows the student's own light/dark setting; its night art survives as
  // one contained band. body.arena-night stays as a hook for the Arène's
  // adapter styles (styles/arenaNight.css).
  const isArenaArea = /^\/(arena|jeux|trivia|tournois|defi|duel|classement)(\/|$)/.test(pathname);
  React.useEffect(() => {
    const root = document.documentElement;
    const dark = theme === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.colorScheme = dark ? 'dark' : 'light';
    document.body.classList.toggle('arena-night', isArenaArea);
  }, [theme, isArenaArea]);

  // Warm the course catalog when the browser is idle so navigating to /courses
  // is instant. The data layer (and Firebase) is imported dynamically here so
  // it stays out of the main bundle and never blocks first paint.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefetch = () => {
      import('../services/dataService')
        .then(({ loadCoursesData }) => {
          queryClient.prefetchQuery({
            queryKey: ['coursesData'],
            queryFn: loadCoursesData,
            staleTime: 5 * 60 * 1000,
          });
        })
        .catch(() => {});
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(prefetch, 1500);
    return () => window.clearTimeout(id);
  }, [queryClient]);

  // Reveal-on-scroll: any element with data-reveal fades + slides in once visible.
  React.useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    // Only now is it safe for CSS to hide anything: the observer exists and is
    // about to be wired up, so everything hidden will get revealed. Without
    // this the page is blank whenever this effect does not run.
    document.documentElement.classList.add('reveal-ready');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-visible');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    const attach = () => document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((el) => io.observe(el));
    attach();
    const mo = new MutationObserver(attach);
    mo.observe(document.body, { subtree: true, childList: true });
    return () => { io.disconnect(); mo.disconnect(); document.documentElement.classList.remove('reveal-ready'); };
  }, []);

  return (
    <div className={shellClassName}>
      <RouteMeta />
      <DownloadAppBanner />
      <a href="#main-content" className="skip-to-content">
        {t('a11y.skipToContent', 'Aller au contenu')}
      </a>
      <NetworkStatus />
      <Navbar />
      <main id="main-content" className="app-shell__main">
        {/* Per-route containment: a broken page (or a lazy chunk that will
            not load) keeps the navbar and offers retry / home / reload. */}
        <RouteErrorBoundary>
          <Outlet />
        </RouteErrorBoundary>
      </main>
      {!isTrivia && <Footer />}
      {!isFocused && <BottomNav />}
      {/* The first-minute steps (grade, school, invite). App-wide, not only on
          the dashboard: a student who signs in from /arena or a course page
          is asked there. Never over an exam or a focused lesson. */}
      {!isFocused && (
        <Suspense fallback={null}>
          <WelcomeGradeModal />
        </Suspense>
      )}
      {showAuthModal && <AuthModal onClose={() => { toggleAuthModal(); useStore.getState().setActiveTab?.('signin'); }} />}
      {showNotifications && (
        <Suspense fallback={null}>
          <div
            className="notification-overlay"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowNotifications(false);
            }}
          >
            <NotificationCenter onClose={() => setShowNotifications(false)} />
          </div>
        </Suspense>
      )}
      {/*
        * Hidden in focus mode, not just styled around.
        *
        * The launcher is `position: fixed` bottom-right at z-index 990 and was
        * rendered on every authenticated screen, including a live exam
        * question and a quiz answer. Redesign plan §6.5: "avoid chat bubbles
        * or global navigation covering response controls", and §6.9: do not
        * introduce assistant access into protected competition just to keep
        * global UI consistent. `isFocused` already covers exam-taking and the
        * transient focus flag the quiz and lesson flows set.
        */}
      {isAuthenticated && !isFocused && <SandraWidget />}
      <SearchOverlay />
      <StreakMilestoneModal isCreole={isCreole} />
    </div>
  );
}
