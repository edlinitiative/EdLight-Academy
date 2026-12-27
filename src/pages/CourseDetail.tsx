import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, WifiOff, Lock } from '../components/icons';
import { useAppData, useCourses } from '../hooks/useData';
import { useCourseProgress } from '../hooks/useProgress';
import YouTubePlayer, { getYouTubeVideoId } from '../components/YouTubePlayer';
import CourseSidebar from '../components/CourseSidebar';
import CourseOverview, { levelTag } from '../components/CourseOverview';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useFocusMode } from '../hooks/useFocusMode';
import useStore, { FREE_VIDEO_LIMIT } from '../contexts/store';
import { chapterTestLessonMap, lessonMastery, masteryNextStep, summarize } from '../../shared/mastery';
import { useCourseMastery } from '../hooks/useMastery';
import { CLOUD_WRITE_EVERY_S, clearVideoPosition, cloudResumeSeconds, resumeSecondsFor, saveVideoPosition } from '../utils/videoPositions';
import MasteryBadge from '../components/MasteryBadge';
import ChapterTestCard from '../components/ChapterTestCard';
import { useAskSandra, SandraFocusPanel } from '../components/SandraWidget';
import { useTranslation } from 'react-i18next';
import '../styles/bd-course.css';
import LessonVideoFrame, { lessonVideoWatchUrl } from '../components/LessonVideoFrame';
import { displayCourseName } from '../utils/courseName';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { EVIDENCE, trackJourney } from '../utils/learningJourney';
import { useLessonCompletion } from '../components/journey/lesson/useLessonCompletion';
import LessonCompleteAction from '../components/journey/lesson/LessonCompleteAction';
import LessonPracticeCard from '../components/journey/lesson/LessonPracticeCard';
import { pickPreviewQuestion, sessionQuestionCount } from '../components/journey/lesson/previewQuestion';
import { courseCover, courseCoverStyle } from '../utils/courseCovers';
import { authoredDescription } from '../utils/lessonCopy';
import { practiceHref } from '../utils/learningJourney';
import { chapterPractice, lessonQuestionCount } from '../components/journey/lesson/chapterPractice';
import { catalogReturnPath, levelFromCourseId } from '../components/journey/lesson/catalogReturn';

// Only the lesson view uses these. Between them they pull in KaTeX and the
// markdown stack (~120 KB gzipped), which delayed the course overview — the
// cover, modules and "Commencer" button — by that much on a slow connection.
const UnitQuiz = lazyWithRetry(() => import('../components/UnitQuiz'));
const Comments = lazyWithRetry(() => import('../components/Comments'));
const FlashcardDeck = lazyWithRetry(() => import('../components/FlashcardDeck'));
const InstructionRenderer = lazyWithRetry(() => import('../components/InstructionRenderer'));

// Writes only happen for a signed-in student watching or finishing a lesson,
// so progressTracking (and the Firestore SDK behind it) loads on first use
// rather than holding up the course overview for every visitor.
const loadProgressTracking = () => import('../services/progressTracking');
const trackVideoProgress = (...args: Parameters<typeof import('../services/progressTracking').trackVideoProgress>) =>
  loadProgressTracking().then((m) => m.trackVideoProgress(...args));
// The completion write that REPORTS its outcome (the older markLessonComplete
// swallows every error, so the screen could not tell saved from failed).
const confirmLessonComplete = (uid: string, courseId: string, lessonId: string) =>
  loadProgressTracking().then(async (m) => {
    const outcome = await m.confirmLessonComplete(uid, courseId, lessonId);
    // A newly finished lesson completes its study-plan video task (P0 P-2).
    if (outcome === 'saved') {
      import('../services/studyPlanService')
        .then((sp) => sp.recordPlanEvent(uid, { kind: 'lesson', courseId, lessonId }, 100))
        .catch(() => {});
    }
    return outcome;
  });

// ── Video resume position ("reprendre la vidéo") ───────────────────────────
// The last playback second per lesson, in localStorage — one bucket per
// student (guests share a guest bucket), see utils/videoPositions.ts. Local +
// tiny so it works for signed-out free-preview viewers too, with no backend
// round-trip.

/** m:ss, for telling the learner exactly where playback resumed. */
function formatClock(total) {
  const s = Math.max(0, Math.floor(Number(total) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A lesson's length in minutes, or 0 when it only carries the data layer's
 *  15-minute fallback (catalog duration placeholder). */
function realMinutes(d: unknown): number {
  const m = parseInt(String(d ?? ''), 10);
  return Number.isFinite(m) && m > 0 && m !== 15 ? m : 0;
}


/** Does this text actually need the Markdown/KaTeX renderer? Maths, or any
 *  deliberate markup (emphasis, a heading, a bullet or numbered line, a
 *  table, a link). Plain sentences do not, and sending them through gains
 *  nothing while risking a rewrite of the author's words. */
function hasRichText(text: string) {
  if (!text) return false;
  if (/\$|\\\(|\\\[/.test(text)) return true; // $x^2$, \( \), \[ \]
  if (/(\*\*|__|`|\|)/.test(text)) return true; // emphasis, code, table
  if (/\[[^\]]+\]\([^)]+\)/.test(text)) return true; // link
  return /^\s{0,3}([-*+]\s|#{1,6}\s|\d{1,2}[.)]\s)/m.test(text); // list / heading line
}

export default function CourseDetail() {
  const { t, i18n } = useTranslation();
  const isCreole = i18n.language === 'ht';
  /** Inline bilingual copy, as elsewhere in this view: the `ht` resource
   *  bundle doesn't carry the lesson-view keys, so a `t()` default would show
   *  French to a Creole reader. FR first, Kreyòl second. */
  const L = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { courseId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading, isError, isFetching, refetch } = useAppData();
  // The lightweight catalog hydrates instantly from localStorage and already
  // carries the full unit/lesson structure — enough to paint this page while
  // the heavy appData query (video URLs, quiz payloads) loads in the
  // background. Clicking a course card should never show a full-page skeleton.
  const { data: catalog } = useCourses();
  const queryClient = useQueryClient();
  const [view, setView] = useState('overview'); // 'overview' | 'lesson'
  const [activeModule, setActiveModule] = useState(0);
  const [activeLesson, setActiveLesson] = useState(0);
  // Deep-link restore bookkeeping (see "Relaunch / deep link" below).
  // `restoredForRef`: the course whose `?lesson=` has been honoured.
  // `pendingRestoreRef`: the lesson id the restore just asked for, until the
  // view has actually switched to it — the URL sync must not run in between.
  const restoredForRef = useRef<string | null>(null);
  const pendingRestoreRef = useRef<string | null>(null);
  const [showQuiz, setShowQuiz] = useState(false);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showComments, setShowComments] = useState(false); // Mobile comments toggle
  // Bumped by the video's "Réessayer": remounts the frame, nothing else.
  const [videoRetry, setVideoRetry] = useState(0);
  const { isAuthenticated, enrolledCourses, user } = useStore();
  // Sandra's own public API (`src/components/SandraWidget`): it composes the
  // grounding, and it is the thing that knows whether she is allowed to help
  // on this screen. The lesson used to poke `setSandraAsk` with a hand-built
  // sentence, which bypassed both.
  const { available: sandraAvailable, reason: sandraReason, ask: askSandra } = useAskSandra();
  const freeVideoIds = useStore((s) => s.freeVideoIds);
  const recordActivity = useStore((s) => s.recordActivity);
  const { progress, failed: progressFailed, retry: retryProgress } = useCourseProgress(courseId);

  // Connectivity, used for honest copy only (the app-wide NetworkStatus banner
  // owns the global message). A queued write must not be reported as saved.
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // ── Completion, confirmed ──────────────────────────────────────────────────
  // `useCourseProgress` reads the progress document ONCE per course, so a
  // lesson marked complete in this session would otherwise never show as
  // complete until a reload. `confirmedIds` holds only ids whose write the
  // server has ACKNOWLEDGED, so it echoes the authoritative document rather
  // than inventing a second progress model. The hook also owns the honest
  // save states (saving / slow / queued / failed) and the duplicate guard —
  // see components/journey/lesson/useLessonCompletion.ts.
  const completion = useLessonCompletion({
    uid: user?.uid,
    courseId,
    offline,
    save: confirmLessonComplete,
    onConfirmed: () => {
      // `confirmLessonComplete` also advances the global streak.
      queryClient.invalidateQueries({ queryKey: ['global-streak'] });
    },
  });
  const completedIds = useMemo(() => {
    const ids = new Set<string>(progress?.completedLessons || []);
    completion.confirmedIds.forEach((id) => ids.add(id));
    return ids;
  }, [progress?.completedLessons, completion.confirmedIds]);
  // What the lesson list is handed: the same document, plus this session's
  // confirmed writes, so the outline's ticks agree with the lesson screen.
  const progressView = useMemo(
    () => (completion.confirmedIds.size > 0 ? { ...(progress || {}), completedLessons: [...completedIds] } : progress),
    [progress, completion.confirmedIds, completedIds],
  );

  const enrichedCourse = data?.courses?.find((c) => c.id === courseId);
  const course = enrichedCourse ?? catalog?.find((c) => c.id === courseId);
  // True while we're showing the catalog version and the enriched one
  // (real video URLs) is still on its way.
  const enriching = !enrichedCourse && (isLoading || isFetching);
  // Any signed-in student can complete a lesson. Nothing calls enrollInCourse
  // any more, so gating on the local enrolled list hid "Terminer la leçon" and
  // switched off video-progress tracking for every newer account (P0 validation).
  const isEnrolled = enrolledCourses.some((c) => c.id === courseId) || (!!isAuthenticated && !!user?.uid);
  const modules = course?.modules ?? [];
  const activeModuleData = modules[activeModule] ?? null;
  const lessonBreakdown = Array.isArray(activeModuleData?.lessons) ? activeModuleData.lessons : [];
  const activeLessonData = lessonBreakdown[activeLesson] ?? null;
  // The lesson's own text only — the course summary is not lesson context —
  // and never the generated "Leçon « … » du cours de … — chapitre …" line,
  // which repeats the crumbs above it (RECHECK item 4).
  const activeDescription = authoredDescription(
    activeLessonData?.objectives
    || activeLessonData?.description
    || activeModuleData?.description
    || activeModuleData?.objective
    || '',
  ) || '';
  const primaryVideoRawCandidate =
    activeLessonData?.videoUrl
    || activeModuleData?.videoUrl
    || lessonBreakdown?.[0]?.videoUrl
    || course?.trailerUrl
    || '';
  // The catalog-only course carries a literal ".../embed/placeholder" URL for
  // video lessons — never feed that to the player; wait for enrichment.
  const primaryVideoRaw = primaryVideoRawCandidate.endsWith('/placeholder')
    ? ''
    : primaryVideoRawCandidate;
  
  // Check if it's a YouTube URL and extract video ID
  const isYouTubeVideo = primaryVideoRaw && (
    primaryVideoRaw.includes('youtube.com') || 
    primaryVideoRaw.includes('youtu.be')
  );
  const youtubeVideoId = isYouTubeVideo ? getYouTubeVideoId(primaryVideoRaw) : null;
  
  // For non-YouTube videos, keep the original URL
  const primaryVideo = primaryVideoRaw;
  
  // Curriculum practice is always available (subject to data availability),
  // so enable Practice regardless of legacy per-video quizzes.
  const hasQuiz = true;

  // lesson_no -> lessonId for the lessons of the ACTIVE unit. This is what lets
  // a chapter test promote the lessons it drew from: the quiz bank tags every
  // question with a Subchapter_Number, and this map turns that number back into
  // the lesson it belongs to. Without it `mastered` is unreachable.
  //
  // lesson_no is only populated on lessons enrichment matched to a video row, so
  // fall back to the `-L<n>` suffix of the lesson id exactly as dataService does
  // — otherwise a course whose videos haven't been enriched yet would yield an
  // empty map and silently never promote anything.
  // Null rather than an empty map, so UnitQuiz can tell "this isn't a chapter
  // test" from "this unit has no attributable lessons" and skip the write.
  const chapterTestLessons = useMemo(() => {
    const map = chapterTestLessonMap(lessonBreakdown);
    return Object.keys(map).length > 0 ? map : null;
  }, [lessonBreakdown]);

  // ── The next step for THIS lesson ──────────────────────────────────────────
  // Mastery comes from users/{uid}/mastery/lessons — the document the MOBILE
  // app writes too — NOT from this course's progress doc. Reading it off
  // `progress` would look free and would cap every lesson at `seen`, since
  // completedLessons is the only rung that array can prove. One read here,
  // handed down to the sidebar and the overview.
  const { mastery, failed: masteryFailed, refresh: refreshMastery } = useCourseMastery(courseId);
  const activeLessonLevel = lessonMastery(mastery[activeLessonData?.id]);

  // Mastery across the ACTIVE unit — the chapter test's gate and its scope.
  const unitLessonIds = useMemo(
    () => lessonBreakdown.map((l) => l?.id).filter(Boolean),
    [lessonBreakdown],
  );
  const unitMastery = useMemo(() => summarize(unitLessonIds, mastery), [unitLessonIds, mastery]);

  // Some units have a chapter test authored as a `type: 'quiz'` lesson (only
  // phys-ns2/3/4 do). Where one exists we send the student to it rather than
  // opening a second, parallel test — one entry point per unit either way.
  const chapterTestLessonIndex = useMemo(
    () => lessonBreakdown.findIndex((l) => l?.type === 'quiz'),
    [lessonBreakdown],
  );
  const [showChapterTest, setShowChapterTest] = useState(false);

  const startChapterTest = () => {
    setShowQuiz(false);
    setShowFlashcards(false);
    if (chapterTestLessonIndex >= 0) {
      // Authored test: it IS a lesson, so just go to it.
      goToLesson(activeModule, chapterTestLessonIndex);
      setShowChapterTest(false);
    } else {
      // No authored test — draw one from the bank for this unit. Every subject
      // has unit-wide questions, so this is available everywhere.
      setShowChapterTest(true);
    }
  };

  // Close the test whenever the student moves to another unit, so it can't
  // stay open over a unit it wasn't drawn from.
  useEffect(() => { setShowChapterTest(false); }, [activeModule]);

  const nextStepLabel = masteryNextStep(activeLessonLevel, isCreole);

  // Stable thread key per visible video (falls back to module id when needed)
  const threadKey = `comments:${courseId}:${activeLessonData?.id || activeModuleData?.id || 'module'}`;

  /** What an "Ask Sandra" from this lesson names — unit and lesson as the
   *  topic, the course by name. It is what the note under the button promises
   *  she is told, so the two must stay the same thing. */
  const lessonAskTopic = [activeModuleData?.title, activeLessonData?.title]
    .filter(Boolean)
    .join(' · ') || String(courseId);

  // Helpers to navigate across lessons and modules (skip empty modules)
  const getModuleLessons = (idx) => (Array.isArray(modules[idx]?.lessons) ? modules[idx].lessons : []);
  const findPrevTarget = (mIdx, lIdx) => {
    const curLessons = getModuleLessons(mIdx);
    if (curLessons.length > 0 && lIdx > 0) return { module: mIdx, lesson: lIdx - 1 };
    for (let m = mIdx - 1; m >= 0; m--) {
      const lessons = getModuleLessons(m);
      if (lessons.length > 0) return { module: m, lesson: lessons.length - 1 };
    }
    return null;
  };
  const findNextTarget = (mIdx, lIdx) => {
    const curLessons = getModuleLessons(mIdx);
    if (curLessons.length > 0 && lIdx < curLessons.length - 1) return { module: mIdx, lesson: lIdx + 1 };
    for (let m = mIdx + 1; m < modules.length; m++) {
      const lessons = getModuleLessons(m);
      if (lessons.length > 0) return { module: m, lesson: 0 };
    }
    return null;
  };
  const prevTarget = findPrevTarget(activeModule, activeLesson);
  const nextTarget = findNextTarget(activeModule, activeLesson);

  // ── Going to a specific lesson ─────────────────────────────────────────────
  // Module and lesson always change TOGETHER, in one commit. There used to be
  // an effect that reset the lesson to 0 whenever the module changed, with a
  // ref to tell it "this one was deliberate" — and that pair is what broke the
  // deep link: when the course was already cached, the restore, the module
  // effect and the lesson effect all ran in the same mount commit, the lesson
  // effect wiped the ref, and the next render reset "Unité 3 · Leçon 4" to
  // Leçon 1. Every module change now names its lesson, so no reset is needed.
  const goToLesson = (mIdx, lIdx) => {
    setActiveModule(mIdx);
    setActiveLesson(lIdx);
  };

  /** First lesson of a module the student hasn't finished — so opening a
   *  chapter resumes it instead of restarting it at lesson 1. */
  const firstUnfinishedIn = (mIdx) => {
    const lessons = getModuleLessons(mIdx);
    const idx = lessons.findIndex((l) => l?.id && !completedIds.has(l.id));
    return idx >= 0 ? idx : 0;
  };

  // The lesson view is an immersive, heads-down task (sheds the bottom tab bar +
  // footer); the overview is a browsing screen that keeps the global chrome.
  useFocusMode(view === 'lesson');

  // Where "Reprendre" should land: the first lesson the learner hasn't completed
  // yet (falls back to the very first lesson for a fresh start).
  const resumeTarget = useMemo(() => {
    for (let m = 0; m < modules.length; m++) {
      const lessons = getModuleLessons(m);
      for (let l = 0; l < lessons.length; l++) {
        if (!completedIds.has(lessons[l]?.id)) return { module: m, lesson: l };
      }
    }
    return { module: 0, lesson: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, completedIds]);
  const hasProgress = completedIds.size > 0;

  const hydrated = useStore(s => s.hydrated);

  // Free-preview gating: signed-out visitors may watch up to FREE_VIDEO_LIMIT
  // distinct video lessons before being asked to create an account.
  const isVideoLesson = !!activeLessonData
    && activeLessonData.type !== 'quiz'
    && !!primaryVideo;
  const currentVideoKey = isVideoLesson ? (activeLessonData?.id || primaryVideoRaw) : null;
  const isCurrentVideoCounted = !!currentVideoKey && freeVideoIds.includes(currentVideoKey);
  const videoLocked = !isAuthenticated
    && isVideoLesson
    && !isCurrentVideoCounted
    && freeVideoIds.length >= FREE_VIDEO_LIMIT;
  const freeVideosRemaining = Math.max(0, FREE_VIDEO_LIMIT - freeVideoIds.length);

  useEffect(() => {
    if (view !== 'lesson') return;
    if (!hydrated || isAuthenticated) return;
    if (!isVideoLesson || !currentVideoKey) return;
    if (isCurrentVideoCounted) return;
    if (freeVideoIds.length >= FREE_VIDEO_LIMIT) {
      // Reached the free limit on a brand-new video — prompt sign up.
      useStore.getState().setShowAuthModal(true);
      return;
    }
    // Count this video toward the free preview allowance.
    useStore.getState().recordFreeVideoView(currentVideoKey);
  }, [view, hydrated, isAuthenticated, isVideoLesson, currentVideoKey, isCurrentVideoCounted, freeVideoIds.length]);

  // Declared BEFORE the restore below, which it must precede: it hands the
  // new course a clean slate, and the restore then opens the linked lesson.
  // It also re-arms that restore. React's StrictMode (dev) runs every mount
  // effect twice; with a one-shot "already restored" ref the second pass reset
  // the view to the overview and the restore, thinking its job done, never
  // ran again — the audit's "Reprendre" link landed on the course overview.
  useEffect(() => {
    restoredForRef.current = null;
    pendingRestoreRef.current = null;
    setView('overview');
    setActiveModule(0);
    setActiveLesson(0);
    setShowQuiz(false);
    setShowFlashcards(false);
  }, [courseId]);

  useEffect(() => {
    if (modules.length > 0 && activeModule >= modules.length) {
      setActiveModule(0);
      setActiveLesson(0);
    }
  }, [modules.length, activeModule]);

  // ── Relaunch / deep link: /courses/:courseId?lesson=<lessonId> ────────────
  // Which lesson is open lived only in component state, so a reload, a shared
  // link or a tap on Home's "Reprendre" dropped the learner back on the course
  // overview with their place lost. The lesson id in the query string is the
  // one part of a lesson view that survives a refresh — and it is the field
  // Sandra's panel reads to know which lesson is on screen.
  const lessonParam = searchParams.get('lesson');
  // A `?lesson=` that no longer exists in this course (renamed, removed).
  const [staleLesson, setStaleLesson] = useState(false);
  useEffect(() => { setStaleLesson(false); }, [courseId]);

  useEffect(() => {
    if (!courseId || restoredForRef.current === courseId) return;
    if (!lessonParam) {
      if (modules.length > 0) restoredForRef.current = courseId;
      return;
    }
    if (modules.length === 0) return; // course structure hasn't loaded yet
    for (let m = 0; m < modules.length; m++) {
      const lIdx = getModuleLessons(m).findIndex((lsn) => lsn?.id === lessonParam);
      if (lIdx >= 0) {
        restoredForRef.current = courseId;
        pendingRestoreRef.current = lessonParam;
        goToLesson(m, lIdx);
        setView('lesson');
        trackJourney('lesson_resume_resolved', { source: 'link', course_id: courseId, lesson_id: lessonParam, outcome: 'opened' });
        return;
      }
    }
    // Stale link: the id isn't in this course. Drop it and stay on the
    // overview — saying so — rather than opening some other lesson.
    restoredForRef.current = courseId;
    setStaleLesson(true);
    trackJourney('lesson_resume_resolved', { source: 'link', course_id: courseId, lesson_id: lessonParam, outcome: 'stale_link' });
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('lesson');
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonParam, modules.length]);

  // Keep the address bar pointing at the lesson actually on screen.
  useEffect(() => {
    if (!courseId) return;
    // Not before the restore above has had its turn. This effect used to run
    // on the very first render — view still 'overview', modules still
    // loading — and delete the `?lesson=` it was meant to follow, so every
    // reload, shared link and Home "Reprendre où vous étiez" landed on the
    // course overview with the lesson lost. Verified in the browser: the
    // param disappeared from the URL before the lesson could open.
    if (restoredForRef.current !== courseId) return;
    // Nor in the commit where the restore asked for the lesson: this render's
    // `view` is still 'overview', so syncing now would delete the very
    // `?lesson=` being opened. Wait until the lesson view is on screen.
    if (pendingRestoreRef.current) {
      if (view !== 'lesson') return;
      pendingRestoreRef.current = null;
    }
    const id = (view === 'lesson' && activeLessonData?.id) || null;
    if (id === (searchParams.get('lesson') || null)) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id) next.set('lesson', id);
      else next.delete('lesson');
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, activeLessonData?.id, courseId, searchParams]);

  useEffect(() => {
    setShowQuiz(false);
    setShowFlashcards(false);
  }, [activeModule]);

  useEffect(() => {
    setShowQuiz(false);
    setShowFlashcards(false);
  }, [activeLesson]);

  // Remember where the learner was so Home can offer "Reprendre où vous étiez".
  useEffect(() => {
    if (!course || !courseId) return;
    const courseName = course.name || course.title || '';
    const lessonTitle = activeLessonData?.title || activeModuleData?.title || '';
    recordActivity({
      type: 'lesson',
      // Carries the lesson, so Home's "Reprendre où vous étiez" reopens the
      // lesson itself rather than the course overview.
      path: activeLessonData?.id && view === 'lesson'
        ? `/courses/${courseId}?lesson=${encodeURIComponent(activeLessonData.id)}`
        : `/courses/${courseId}`,
      title: courseName || lessonTitle || String(courseId),
      subtitle: lessonTitle && lessonTitle !== courseName ? lessonTitle : undefined,
      ts: Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, course?.name, activeModuleData?.id, activeLessonData?.id, view]);

  // Saving a completion has honest outcomes and the screen says which; the
  // hook keeps them per lesson, so a late answer for one lesson can never
  // acknowledge another, and refuses a second write while one is pending.
  const activeEntry = completion.entryFor(activeLessonData?.id);
  const handleMarkComplete = () => {
    if (!activeLessonData?.id) return;
    completion.complete(activeLessonData.id);
  };

  const goToNextLesson = () => {
    if (!nextTarget) return;
    goToLesson(nextTarget.module, nextTarget.lesson);
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  // Check if current lesson is completed (the progress document, plus any
  // completion this session has had confirmed).
  const isLessonCompleted = !!activeLessonData?.id && completedIds.has(activeLessonData.id);

  // The lesson's ONE primary action: finish it if it isn't finished, otherwise
  // go on to the next one. Naming it here lets the quiet previous/next pager
  // below drop its "Suivant", which was the same tap as the big blue button
  // directly above it — two controls competing to be the next step.
  // A completed lesson's primary lives in the completion panel (practice for
  // this chapter, or the next lesson when the bank has nothing for it).
  const lessonPrimary: 'complete' | 'done' | 'next' | null =
    activeLessonData?.type === 'quiz'
      ? null
      : isLessonCompleted && isAuthenticated
        ? 'done'
        : isEnrolled && !isLessonCompleted
          ? 'complete'
          : nextTarget
            ? 'next'
            : null;

  // What practice this lesson can honestly promise. The practice page scopes
  // by unit, so the count is the unit's bank rows and the label says chapter.
  const practice = useMemo(() => chapterPractice({
    quizBank: data?.quizBank,
    courseCode: course?.code,
    module: activeModuleData,
    lessonId: activeLessonData?.id,
  }), [data?.quizBank, course?.code, activeModuleData, activeLessonData?.id]);
  // Bank rows tagged to THIS lesson — only these make the in-page exercises
  // lesson-specific. null while the bank loads.
  const lessonQuestions = useMemo(
    () => lessonQuestionCount(data?.quizBank, course?.code, activeModuleData, activeLessonData?.lesson_no),
    [data?.quizBank, course?.code, activeModuleData, activeLessonData?.lesson_no],
  );
  // Question 1 of the chapter, live on the practice card, and how many the
  // session the card opens will really hold.
  const previewQuestion = useMemo(
    () => pickPreviewQuestion(data?.quizBank, course?.code, activeModuleData, activeLessonData?.lesson_no),
    [data?.quizBank, course?.code, activeModuleData, activeLessonData?.lesson_no],
  );
  const sessionCount = useMemo(
    () => sessionQuestionCount(data?.quizBank, course?.code, activeModuleData),
    [data?.quizBank, course?.code, activeModuleData],
  );

  // How far this unit has actually been taken — read off the same document, so
  // it can never disagree with the lesson list.
  const unitCompletedCount = lessonBreakdown.filter((l) => l?.id && completedIds.has(l.id)).length;

  // One practice surface at a time: while a set is open the launchers step
  // aside instead of sitting under it offering the same thing again.
  const practiceOpen = showQuiz || showFlashcards || showChapterTest;
  const practiceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!practiceOpen) return;
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    practiceRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, [practiceOpen]);

  // Per-lesson key for saving/restoring the video position.
  const positionKey = courseId && activeLessonData?.id ? `${courseId}:${activeLessonData.id}` : '';
  const lastSavedRef = useRef({ key: '', t: -100 });
  const lastCloudRef = useRef({ key: '', t: -100, done: false });

  // Where to resume this lesson's video (0 if none / completed). Recomputed when
  // the lesson changes; the player remounts per video via its key.
  // This device's position wins; otherwise the position saved to the
  // student's progress doc on another device (cross-device resume, CON-02).
  const cloudWatch = activeLessonData?.id ? progress?.watchedVideos?.[activeLessonData.id] : null;
  const resumeSeconds = useMemo(() => {
    if (!positionKey || isLessonCompleted) return 0;
    const local = resumeSecondsFor(user?.uid, positionKey);
    if (local) return local;
    return cloudResumeSeconds(cloudWatch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionKey, youtubeVideoId, isLessonCompleted, user?.uid, cloudWatch?.watchDuration]);

  // "Recommencer" — a resume the learner didn't want. Forgetting the stored
  // second and remounting the player (the token is part of its key) is the
  // whole mechanism; it is deliberately per-lesson, so leaving and coming
  // back still resumes.
  const [restart, setRestart] = useState({ key: '', token: 0 });
  const startedFrom = restart.key === positionKey ? 0 : resumeSeconds;
  const restartVideo = () => {
    clearVideoPosition(user?.uid, positionKey);
    lastSavedRef.current = { key: '', t: -100 };
    setRestart((r) => ({ key: positionKey, token: r.token + 1 }));
  };

  // Handle YouTube player time updates for progress tracking
  const handleVideoTimeUpdate = ({ currentTime, duration }) => {
    // Persist resume position for everyone (throttled to ~5s), independent of
    // enrolment/auth so free-preview viewers also get resume.
    if (positionKey && Number.isFinite(currentTime)) {
      const last = lastSavedRef.current;
      if (last.key !== positionKey || Math.abs(currentTime - last.t) >= 5) {
        lastSavedRef.current = { key: positionKey, t: currentTime };
        saveVideoPosition(user?.uid, positionKey, currentTime, duration);
      }
    }

    if (!user?.uid || !isEnrolled || !activeLessonData) return;

    // Track video progress when user watches 10+ seconds. Throttled: the
    // player reports every second and each write is a read + write of the
    // progress doc — it used to run every second of playback (and of pause).
    // Now: at most every CLOUD_WRITE_EVERY_S of playback, plus the first time
    // the 90% "completed" mark is crossed.
    const done = currentTime >= duration * 0.9;
    const cloud = lastCloudRef.current;
    const due = cloud.key !== positionKey
      || Math.abs(currentTime - cloud.t) >= CLOUD_WRITE_EVERY_S
      || (done && !cloud.done);
    if (currentTime >= 10 && due) {
      lastCloudRef.current = { key: positionKey, t: currentTime, done: done || cloud.done };
      trackVideoProgress(user.uid, courseId, activeLessonData.id, {
        watchDuration: currentTime,
        totalDuration: duration,
        completed: currentTime >= duration * 0.9 // 90% watched = completed
      });
    }
  };

  // Handle when YouTube video ends
  const handleVideoEnded = () => {
    if (!user?.uid || !isEnrolled || !activeLessonData) return;
    
    // Mark video as fully watched
    trackVideoProgress(user.uid, courseId, activeLessonData.id, {
      watchDuration: activeLessonData.duration * 60 || 600,
      totalDuration: activeLessonData.duration * 60 || 600,
      completed: true
    });
  };

  // Track video view when user spends time on a video lesson (fallback for non-YouTube)
  useEffect(() => {
    if (!user?.uid || !isEnrolled || !activeLessonData || activeLessonData.type !== 'video') {
      return;
    }

    // For non-YouTube videos, mark as watched after 10 seconds
    if (!youtubeVideoId) {
      const timer = setTimeout(() => {
        trackVideoProgress(user.uid, courseId, activeLessonData.id, {
          watchDuration: 10,
          totalDuration: activeLessonData.duration * 60 || 600,
          completed: false
        });
      }, 10000);

      return () => clearTimeout(timer);
    }
  }, [activeLessonData, user, isEnrolled, youtubeVideoId]);

  // The course's own curated board: the poster for lesson videos whose every
  // still is covered by the teacher's tablet menu (never a plain block).
  const posterFallback = useMemo(() => {
    const src = courseCover(courseId);
    return src ? { src, style: courseCoverStyle(courseId) as React.CSSProperties | undefined } : null;
  }, [courseId]);
  const level = levelTag(courseId);

  // Whether the live question was answered before the handoff (analytics).
  const previewAnsweredRef = useRef(false);
  useEffect(() => { previewAnsweredRef.current = false; }, [activeModule, activeLesson, courseId]);
  const openPractice = () => {
    if (practice.status !== 'ready') return;
    trackJourney('practice_handoff_opened', {
      source: 'lesson',
      course: course?.code || undefined,
      course_id: courseId,
      unit: practice.unit,
      lesson_id: activeLessonData?.id,
      mode: 'quiz',
      count: practice.count,
      scope: 'unit',
      preview_answered: previewAnsweredRef.current,
    });
  };

  if (isLoading && !course) {
    return (
      <div className="bd-wrap bd-page">
        <LoadingState className="bd-co bd-co--loading" label={L('Chargement du cours…', 'N ap chaje kou a…')}>
          <div className="bd-co__head">
            <div className="bd-co__intro">
              <div className="bd-skel" style={{ width: 140, height: 14 }} />
              <div className="bd-skel" style={{ width: '70%', height: 38, marginTop: 12 }} />
              <div className="bd-skel" style={{ width: '90%', height: 16, marginTop: 16 }} />
              <div className="bd-skel" style={{ width: '75%', height: 16, marginTop: 8 }} />
              <div className="bd-skel" style={{ width: 280, height: 44, marginTop: 24 }} />
            </div>
            <div className="bd-board bd-skel" />
          </div>
          <div className="bd-sec">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="bd-row"><div className="bd-skel" style={{ width: '60%', height: 20 }} /></div>
            ))}
          </div>
        </LoadingState>
      </div>
    );
  }

  if (isError && !data && !course) {
    return (
      <div className="bd-wrap bd-page">
        <ErrorState
          page
          onRetry={() => refetch()}
          retrying={isFetching}
          action={{ label: L('Tous les cours', 'Tout kou yo'), onClick: () => navigate('/courses') }}
        />
      </div>
    );
  }

  if (!course && (isLoading || isFetching)) {
    // Neither the catalog nor appData knows this course yet, but a fetch is
    // still in flight — don't flash "course not found".
    return null;
  }

  if (!course) {
    // An unknown or removed course. Keep the student's class (read off the id)
    // on the way back, rather than dropping them on an unfiltered catalogue.
    const backTo = catalogReturnPath(location.state, levelFromCourseId(courseId));
    return (
      <div className="bd-wrap bd-page">
        <div className="bd-empty">
          <h1 className="bd-h2">{t('courses.notAvailableTitle', L('Ce cours n\'est pas disponible', 'Kou sa a pa disponib'))}</h1>
          <p className="bd-mute" style={{ margin: '8px 0 20px' }}>{t('courses.notAvailableBody', L('Nous n\'avons pas trouvé le cours que vous cherchez.', 'Nou pa jwenn kou w ap chèche a.'))}</p>
          <button className="bd-btn bd-btn--primary" onClick={() => navigate(backTo)}>
            {t('courses.returnToCatalog', L('Retour au catalogue', 'Retounen nan katalòg la'))}
          </button>
        </div>
      </div>
    );
  }

  const lessonTitle = activeLessonData?.title || activeModuleData?.title || course.name;
  const courseName = displayCourseName(course.name || course.title);
  const isQuizLesson = activeLessonData?.type === 'quiz';
  const lessonMins = realMinutes(activeLessonData?.duration);
  const lessonCount = lessonBreakdown.length;
  const watchUrl = primaryVideo ? lessonVideoWatchUrl(primaryVideo) : null;

  // The ONE solid action: this chapter's exercises; the next lesson when the
  // chapter has none. The exhausted-preview gate owns the screen's solid
  // button while it shows, so the exercises step down to quiet.
  const primaryKind: 'practice' | 'loading' | 'next' | null = isQuizLesson
    ? null
    : practice.status === 'ready'
      ? 'practice'
      : practice.status === 'loading'
        ? 'loading'
        : nextTarget ? 'next' : null;
  const primaryClass = `bd-btn ${videoLocked ? 'bd-btn--quiet' : 'bd-btn--primary'} bd-lsn__primary`;
  const exercisesLabel = L('Faire les exercices', 'Fè egzèsis yo');

  const lessonMeta = [
    lessonCount > 0 ? L(`Leçon ${activeLesson + 1} sur ${lessonCount}`, `Leson ${activeLesson + 1} sou ${lessonCount}`) : '',
    lessonMins > 0 ? `${lessonMins} min` : '',
  ].filter(Boolean).join(', ');

  return (
    <div className={`bd-course${view === 'lesson' ? ' bd-course--lesson' : ''}`}>
      {view === 'overview' ? (
        <CourseOverview
          course={course}
          modules={modules}
          progress={progressView}
          mastery={mastery}
          isEnrolled={isEnrolled}
          resumeTarget={resumeTarget}
          hasProgress={hasProgress}
          staleLesson={staleLesson}
          backTo={catalogReturnPath(location.state)}
          progressFailed={progressFailed || !!masteryFailed}
          onRetryProgress={() => {
            if (progressFailed) retryProgress();
            if (masteryFailed) void refreshMastery();
          }}
          onStart={() => {
            const target = getModuleLessons(resumeTarget.module)[resumeTarget.lesson];
            if (hasProgress) {
              trackJourney('lesson_resume_resolved', { source: 'overview', course_id: courseId, lesson_id: target?.id, outcome: 'opened' });
            }
            setStaleLesson(false);
            goToLesson(resumeTarget.module, resumeTarget.lesson);
            setView('lesson');
            window.scrollTo({ top: 0 });
          }}
          onSelectLesson={(mIdx, lIdx) => {
            setStaleLesson(false);
            goToLesson(mIdx, lIdx);
            setView('lesson');
            window.scrollTo({ top: 0 });
          }}
          onSelectModule={(mIdx) => {
            // Opening a chapter RESUMES it: the first lesson of that chapter
            // the student hasn't finished, not lesson 1 again.
            setStaleLesson(false);
            goToLesson(mIdx, firstUnfinishedIn(mIdx));
            setView('lesson');
          }}
        />
      ) : (
        <Suspense fallback={<div className="bd-wrap bd-page"><div className="bd-board bd-skel" /></div>}>
          <div className="bd-wrap bd-page bd-lsn">
            <div className="bd-lsn__cols">
              <div className="bd-lsn__main">
                {/* Where this lesson sits; the course name is the way back. */}
                <p className="bd-crumb bd-lsn__crumb">
                  <button type="button" className="bd-lsn__back" onClick={() => setView('overview')}>
                    <span className="qz__sr-only">{L('Retour au cours', 'Retounen nan kou a')} : </span>
                    {courseName}
                  </button>
                  {L(`, chapitre ${activeModule + 1}`, `, chapit ${activeModule + 1}`)}
                  {lessonCount > 0 && (
                    <span className="bd-lsn__crumb-lesson">
                      {L(`, leçon ${activeLesson + 1} sur ${lessonCount}`, `, leson ${activeLesson + 1} sou ${lessonCount}`)}
                    </span>
                  )}
                </p>

                {/* ── The lesson itself: its real board, edge to edge ─────── */}
                <div className="bd-lsn__media" aria-busy={enriching && !primaryVideo ? true : undefined}>
                  {videoLocked ? (
                    <div className="bd-fill bd-lsn-gate">
                      <Lock size={22} aria-hidden="true" />
                      <h2 className="bd-h2">
                        {t('courses.gateTitle', L('Créez un compte gratuit pour continuer', 'Kreye yon kont gratis pou kontinye'))}
                      </h2>
                      <p className="bd-mute">
                        {t('courses.gateText', L(
                          `Vous avez profité de vos ${FREE_VIDEO_LIMIT} vidéos gratuites. Inscrivez-vous gratuitement pour débloquer tous les cours, quiz et examens.`,
                          `Ou gade ${FREE_VIDEO_LIMIT} videyo gratis ou yo. Enskri gratis pou louvri tout kou, quiz ak egzamen yo.`,
                        ))}
                      </p>
                      <button className="bd-btn bd-btn--primary" onClick={() => useStore.getState().setShowAuthModal(true)}>
                        {t('courses.gateCta', L('Créer un compte gratuit', 'Kreye yon kont gratis'))}
                      </button>
                    </div>
                  ) : isQuizLesson ? null : primaryVideo ? (
                    youtubeVideoId ? (
                      <div className="bd-lsn-video">
                        <div className="bd-board bd-lsn-video__board">
                          <YouTubePlayer
                            key={`${youtubeVideoId}:${restart.token}`}
                            videoId={youtubeVideoId}
                            title={lessonTitle}
                            onTimeUpdate={handleVideoTimeUpdate}
                            onEnded={handleVideoEnded}
                            startSeconds={startedFrom}
                          />
                        </div>
                        {/* Continuity, stated plainly: where playback picked
                            up, and the start of the video back if unwanted. */}
                        <div className="bd-player bd-lsn-video__bar">
                          <span className="bd-num">
                            {startedFrom > 0
                              ? L(`Reprise à ${formatClock(startedFrom)}`, `Nou repran nan ${formatClock(startedFrom)}`)
                              : lessonMins > 0 ? `${lessonMins} min` : L('Vidéo de la leçon', 'Videyo leson an')}
                          </span>
                          <span className="bd-player__track" aria-hidden="true" />
                          {startedFrom > 0 && (
                            <button type="button" className="bd-lsn-video__barlink" onClick={restartVideo}>
                              {L('Recommencer depuis le début', 'Rekòmanse depi nan konmansman')}
                            </button>
                          )}
                          {watchUrl && (
                            <a className="bd-lsn-video__barlink" href={watchUrl} target="_blank" rel="noopener noreferrer">
                              {L('Ouvrir sur YouTube', 'Louvri sou YouTube')}
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <LessonVideoFrame
                        key={`${primaryVideo}:${videoRetry}`}
                        src={primaryVideo}
                        title={lessonTitle}
                        isCreole={isCreole}
                        offline={offline}
                        onRetry={() => setVideoRetry((n) => n + 1)}
                        minutes={lessonMins}
                        fallback={posterFallback}
                        level={level}
                      />
                    )
                  ) : enriching ? (
                    // Video URL is still loading (catalog paint, appData in flight).
                    <div className="bd-lsn-video"><div className="bd-board bd-skel" /><div className="bd-player" /></div>
                  ) : (
                    <div className="bd-fill bd-lsn-novideo">
                      <p>{t('courses.videoPlaceholder', L(
                        'Le contenu vidéo apparaîtra ici dès qu’il sera disponible.',
                        'Kontni videyo a ap parèt isit la lè li disponib.',
                      ))}</p>
                    </div>
                  )}
                  {offline && isVideoLesson && (
                    <p className="bd-tiny bd-lsn__notice">
                      <WifiOff size={14} aria-hidden="true" />
                      {L(
                        'Tu es hors ligne. La vidéo a besoin d’une connexion ; le texte de cette leçon reste lisible.',
                        'Ou pa gen koneksyon. Videyo a bezwen entènèt ; tèks leson sa a rete la.',
                      )}
                    </p>
                  )}
                </div>

                {/* ── Title row: the lesson, and its ONE next step ───────── */}
                <div className="bd-lsn__head">
                  <div className="bd-lsn__titles">
                    <h1 className="bd-h1 bd-lsn__title">{lessonTitle}</h1>
                    <p className="bd-lsn__meta">
                      {lessonMeta && <span>{lessonMeta}.</span>}
                      {isEnrolled && lessonCount > 0 && unitCompletedCount > 0 && (
                        <span>
                          {L(
                            `${unitCompletedCount}/${lessonCount} terminées dans ce chapitre.`,
                            `${unitCompletedCount}/${lessonCount} fini nan chapit sa a.`,
                          )}
                        </span>
                      )}
                      {/* The next step for this lesson, where the lesson is
                          named. Hidden at `none`. */}
                      {isEnrolled && !isQuizLesson && activeLessonLevel !== 'none' && (
                        <span className="bd-lsn__mastery">
                          <MasteryBadge level={activeLessonLevel} isCreole={isCreole} />
                          <span>{nextStepLabel || t('courses.masteryDone', L('Rien à revoir ici.', 'Pa gen anyen pou revize isit.'))}</span>
                        </span>
                      )}
                    </p>
                  </div>
                  {(primaryKind || nextTarget) && (
                    <div className="bd-lsn__acts">
                      {nextTarget && primaryKind !== 'next' && (
                        <button type="button" className="bd-link bd-link--sm bd-lsn__next" onClick={goToNextLesson}>
                          {L('Leçon suivante', 'Pwochen leson')}
                        </button>
                      )}
                      {primaryKind === 'practice' && practice.status === 'ready' && (
                        <Link to={practice.href} className={primaryClass} onClick={openPractice}>
                          {exercisesLabel}
                        </Link>
                      )}
                      {primaryKind === 'loading' && (
                        <button type="button" className={primaryClass} disabled aria-busy="true">{exercisesLabel}</button>
                      )}
                      {primaryKind === 'next' && (
                        <button type="button" className={primaryClass} onClick={goToNextLesson}>
                          {L('Leçon suivante', 'Pwochen leson')}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Authored lesson text only (utils/lessonCopy). */}
                {activeDescription && (
                  <div className="bd-lsn__desc">
                    {hasRichText(activeDescription) ? (
                      <InstructionRenderer text={activeDescription} />
                    ) : (
                      <p>{activeDescription}</p>
                    )}
                  </div>
                )}

                {/* ── Everything else, as text links ─────────────────────── */}
                {!isQuizLesson && (
                  <div className="bd-lsn__tools">
                    {!isAuthenticated && !videoLocked && isVideoLesson && (
                      <span className="bd-tiny">
                        {freeVideosRemaining > 0
                          ? L(
                              `Aperçu gratuit : ${freeVideosRemaining} vidéo${freeVideosRemaining > 1 ? 's' : ''} restante${freeVideosRemaining > 1 ? 's' : ''}`,
                              `Apèsi gratis : ${freeVideosRemaining} videyo ki rete`,
                            )
                          : L('Aperçu gratuit : dernière vidéo', 'Apèsi gratis : dènye videyo')}
                      </span>
                    )}
                    {lessonPrimary === 'complete' && (
                      <LessonCompleteAction entry={activeEntry} isCreole={isCreole} onComplete={handleMarkComplete} />
                    )}
                    {isLessonCompleted && (
                      <span className={`bd-lsn__done${completion.freshId === activeLessonData?.id ? ' is-fresh' : ''}`}>
                        <span className="bd-lsn__done-word">
                          <Check size={15} weight="bold" aria-hidden="true" />
                          {isCreole ? EVIDENCE.completed.ht : EVIDENCE.completed.fr}
                        </span>
                        <span className="bd-tiny">{L('La maîtrise se construit avec la pratique.', 'Metriz la bati ak pratik.')}</span>
                      </span>
                    )}
                    {prevTarget && (
                      <button type="button" className="bd-link bd-link--sm" onClick={() => goToLesson(prevTarget.module, prevTarget.lesson)}>
                        {L('Précédente', 'Anvan')}
                      </button>
                    )}
                    {lessonQuestions != null && lessonQuestions > 0 && (
                      <button type="button" className="bd-link bd-link--sm" onClick={() => setShowQuiz(true)}>
                        {L(`Exercices de la leçon · ${lessonQuestions}`, `Egzèsis leson an · ${lessonQuestions}`)}
                      </button>
                    )}
                    {hasQuiz && (
                      <button type="button" className="bd-link bd-link--sm" onClick={() => setShowFlashcards(true)}>
                        {L('Flashcards', 'Kat etid')}
                      </button>
                    )}
                    {/* Sandra, from inside the lesson. She receives the page
                        and the titles, never the student's answers. */}
                    {isAuthenticated && (
                      <button
                        type="button"
                        className="bd-link bd-link--sm"
                        disabled={!sandraAvailable}
                        title={sandraAvailable
                          ? L('Elle voit le nom de la leçon, jamais tes réponses.', 'Li wè non leson an, jamè repons ou yo.')
                          : sandraReason || undefined}
                        onClick={() => askSandra({
                          question: isCreole ? 'Ede m konprann leson sa a' : 'Aide-moi à comprendre cette leçon',
                          topic: lessonAskTopic,
                          course: course?.name || course?.title || undefined,
                        })}
                      >
                        {L('Demander à Sandra', 'Mande Sandra')}
                      </button>
                    )}
                  </div>
                )}

                {/* A chapter-test lesson IS the test. */}
                {isQuizLesson && (
                  <div className="bd-lsn-open">
                    {/* Remount per unit+lesson: the frozen draw otherwise
                        survived a jump to another unit's quiz lesson. */}
                    <UnitQuiz
                      key={`quiz:${activeModuleData?.id ?? ''}:${activeLessonData?.id ?? ''}`}
                      subjectCode={course?.code}
                      unitId={undefined}
                      chapterNumber={activeModuleData?.unit_no}
                      subchapterNumber={undefined}
                      courseId={courseId}
                      lessonId={activeLessonData?.id}
                      chapterTestLessons={chapterTestLessons}
                      onClose={undefined}
                    />
                  </div>
                )}

                {/* ── "Vérifie que tu as compris", or the set it opened ──── */}
                {!isQuizLesson && (
                  <div className="bd-lsn__practice" ref={practiceRef}>
                    {!practiceOpen ? (
                      <LessonPracticeCard
                        isCreole={isCreole}
                        practice={practice}
                        sessionCount={sessionCount}
                        unitTitle={activeModuleData?.title}
                        question={previewQuestion}
                        otherPracticeHref={course?.code ? practiceHref({ course: course.code, from: 'lesson' }) : null}
                        onOpenPractice={openPractice}
                        onAnswered={() => { previewAnsweredRef.current = true; }}
                      >
                        {/* The chapter test — the only route to `mastered`. */}
                        {isEnrolled && (
                          <ChapterTestCard summary={unitMastery} unitTitle={activeModuleData?.title} onStart={startChapterTest} />
                        )}
                      </LessonPracticeCard>
                    ) : (
                      <section className="bd-lsn-open" aria-labelledby="lesson-practice-open-title">
                        <h2 id="lesson-practice-open-title" className="bd-h3">
                          {showChapterTest
                            ? L('Test du chapitre', 'Tès chapit la')
                            : showFlashcards
                              ? L('Flashcards', 'Kat etid')
                              : L('S’exercer sur cette leçon', 'Egzèse sou leson sa a')}
                        </h2>
                        {showChapterTest && (
                          <UnitQuiz
                            key={`test:${activeModuleData?.id ?? ''}`}
                            subjectCode={course?.code}
                            unitId={undefined}
                            chapterNumber={activeModuleData?.unit_no}
                            /* No subchapterNumber: the test draws from the WHOLE unit. */
                            subchapterNumber={undefined}
                            courseId={courseId}
                            /* Not a lesson, so it scores no lesson of its own. */
                            lessonId={undefined}
                            chapterTestLessons={chapterTestLessons}
                            limit={12}
                            onClose={() => { setShowChapterTest(false); refreshMastery(); }}
                          />
                        )}
                        {showQuiz && hasQuiz && (
                          /* lessonId attributes the score to the lesson. */
                          <UnitQuiz
                            key={`practice:${activeModuleData?.id ?? ''}:${activeLessonData?.id ?? ''}`}
                            subjectCode={course?.code}
                            unitId={undefined}
                            chapterNumber={activeModuleData?.unit_no}
                            subchapterNumber={activeLessonData?.lesson_no}
                            courseId={courseId}
                            lessonId={activeLessonData?.id}
                            onClose={() => { setShowQuiz(false); refreshMastery(); }}
                          />
                        )}
                        {showFlashcards && hasQuiz && (
                          <FlashcardDeck
                            subjectCode={course?.code}
                            chapterNumber={activeModuleData?.unit_no}
                            subchapterNumber={activeLessonData?.lesson_no}
                            onClose={() => setShowFlashcards(false)}
                          />
                        )}
                      </section>
                    )}
                  </div>
                )}

                {/* A quiet account prompt, after the learning. */}
                {!isAuthenticated && !videoLocked && (
                  <p className="bd-small bd-mute bd-lsn__signup">
                    {L('Garde ta progression d’un appareil à l’autre.', 'Kenbe pwogrè ou sou tout aparèy ou yo.')}{' '}
                    <button type="button" className="bd-link bd-link--sm" onClick={() => useStore.getState().setShowAuthModal(true)}>
                      {t('courses.signUpFree', L('Créer un compte gratuit', 'Kreye yon kont gratis'))}
                    </button>
                  </p>
                )}

                {/* Discussion — secondary, collapsed until asked for. */}
                <div className={`bd-lsn-disc${showComments ? ' is-open' : ''}`}>
                  <button
                    className="bd-lsn-disc__row"
                    onClick={() => setShowComments(!showComments)}
                    type="button"
                    aria-expanded={showComments}
                    aria-controls="lesson-discussion"
                  >
                    <span>{L('Questions et discussion', 'Kesyon ak diskisyon')}</span>
                    <ChevronDown size={18} className="bd-lsn-disc__chev" aria-hidden="true" />
                  </button>
                  <div id="lesson-discussion">
                    {/* Mounted on demand: a thread nobody opened shouldn't
                        cost a read on a phone connection. */}
                    {showComments && (
                      <Comments
                        threadKey={threadKey}
                        isAuthenticated={isAuthenticated}
                        onRequireAuth={() => useStore.getState().toggleAuthModal()}
                      />
                    )}
                  </div>
                </div>
              </div>

              <CourseSidebar
                courseId={courseId}
                modules={modules}
                activeModule={activeModule}
                activeLesson={activeLesson}
                progress={progressView}
                isEnrolled={isEnrolled}
                onSelectLesson={(moduleIdx, lessonIdx) => {
                  goToLesson(moduleIdx, lessonIdx);
                  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
                  if (window.innerWidth < 900) window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
                }}
              />
            </div>
          </div>
        </Suspense>
      )}

      {/* Layout unmounts the global Sandra widget in focus mode, so the lesson
          hosts the panel its "Demander à Sandra" opens. */}
      {view === 'lesson' && <SandraFocusPanel />}
    </div>
  );
}
