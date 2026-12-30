/**
 * QuizzesScreen — the question bank: general practice (Subject → Level →
 * Chapter) and the receiving end of every practice handoff (LJ-06).
 *
 *   browse    pick a subject, a level, a chapter (chapters come from the
 *             course's real units, not the bank's "Général" catch-all)
 *   entry     PracticeEntry: topic, mode, real count, what is saved, Commencer
 *   taking    PracticeRunner (quiz or open practice)
 *   results   PracticeResult: tallies, what was saved, one next action,
 *             corrections, Révision for this topic
 *
 * A handoff arrives as `route.params.handoff` (utils/learningJourney
 * `practiceParams`). It is resolved against loaded data in one pass, so the
 * entry never flashes "0 questions"; a stale or unknown scope lands on the
 * browse list with an explanation and an explicit choice, never a silent
 * swap. Mounted in the Courses stack and in the Exams tab stack (ExamsNavigator).
 */
import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { View, Text, ScrollView, RefreshControl, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { ChevronRight, RotateCcw, ListChecks } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePracticeQuizzes, useCourses } from '../hooks/useData';
import { logAnswerEvent } from '../services/answerEventsService';
import { useCrowdOrderedQuestions } from '../hooks/useCrowdOrderedQuestions';
import useStore from '../contexts/store';
import { ErrorState, EmptyState, SkeletonGroup, Skeleton, SkeletonRows } from '../components/StateViews';
import SubjectIcon from '../components/ui/SubjectIcon';
import { useSubjectAccent } from '../theme/subjectAccent';
import { useColors, typeScale, fonts } from '../theme/theme';
import { Tabs, Sheet, Segmented, HeroBlock, StatNumber, Label, MiniBar } from '../components/bd';
import SubpageHeader from '../components/exams/SubpageHeader';
import { Bar } from '../components/journey/practice/bdPractice';
import { summarize, type ProgressMap } from '../utils/mastery';
import { OfflinePacksHeaderButton } from '../components/OfflinePacksEntry';
import { tapLight, success, warn } from '../utils/haptics';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import BeatMyScoreCard from '../components/share/BeatMyScoreCard';
import DefiHandoffCard from '../components/DefiHandoffCard';
import ReviewSession from '../components/ReviewSession';
import { recordQuizBankAnswer } from '../services/skillStore';
import { resolveCorrectIndex, normKey } from '../utils/practiceCards';
import { dueQuestionIds } from '../utils/review';
import { readPracticeHandoff, trackJourney, type PracticeHandoff } from '../utils/learningJourney';
import { readableCourseMeta } from '../services/searchIndex';
import { displayCourseName } from '../utils/courseName';
import { reviewPlaces, reviewPlacesLine } from '../components/home/homeLayout';
import { practicePackLabel } from '../services/dataService';
import PracticeEntry, { ScopeNotice } from '../components/journey/practice/PracticeEntry';
import PracticeRunner, { type FinishReason } from '../components/journey/practice/PracticeRunner';
import PracticeResult from '../components/journey/practice/PracticeResult';
import { ExplainProvider } from '../components/sandra/ExplainSheet';
import { useReviewConfirmation } from '../components/journey/practice/useReviewConfirmation';
import { useOnline } from '../components/journey/practice/useOnline';
import { questionsLabel } from '../components/journey/practice/copy';
import type { ReviewScope } from '../components/journey/practice/reviewScope';
import { recordPlanEvent } from '../services/planEvents';
import {
  DEFAULT_QUIZ_LENGTH, QUIZ_LENGTHS, buildDeck, chooseNextAction, fisherYates, itemFromQuizQuestion, reviewIdsOf, sessionSlice, tally,
  type LogEntry, type SessionItem, type SessionMode,
} from '../components/journey/practice/session';
import {
  COURSE_WIDE, chaptersFor, countQuizzable, courseWideScope, findCourse, itemsForScope, normalizeCourseCode,
  resolvePracticeScope, scopeForChapter, type BrowseChapter, type ResolvedScope,
} from '../components/journey/practice/practiceScope';
import Icon from '../components/ui/Icon';

type Translate = (fr: string, ht: string) => string;

/** A subject tab's words: the full name the website uses, never a bank code. */
const SUBJECT_TAB: Record<string, [string, string]> = {
  hist: ['Histoire', 'Istwa'], histoire: ['Histoire', 'Istwa'],
  maths: ['Mathématiques', 'Matematik'], math: ['Mathématiques', 'Matematik'],
  chem: ['Chimie', 'Chimi'], phys: ['Physique', 'Fizik'], econ: ['Économie', 'Ekonomi'],
};
function subjectTabLabel(baseName: string, isCreole: boolean): string {
  const hit = SUBJECT_TAB[baseName.trim().toLowerCase()];
  return hit ? hit[isCreole ? 1 : 0] : baseName;
}

/** Pretty subject name — the part before " — " in a grouped quiz title. */
function subjectNameOf(quiz: any): string {
  const title = String(quiz?.title ?? '');
  const before = title.split(' — ')[0]?.trim();
  return before || String(quiz?.subject ?? 'Divers');
}

/**
 * Split a quiz's subject code ("CHEM-NSI") into a BASE subject ("Chimie") and a
 * GRADE LEVEL ("NSI"), so the bank reads Subject → Level → Chapter.
 */
function subjectParts(quiz: any): { baseName: string; baseCode: string; levelLabel: string | null } {
  const fullName = subjectNameOf(quiz);
  const code = String(quiz?.subject ?? '');
  const dash = code.indexOf('-');
  const baseCode = (dash >= 0 ? code.slice(0, dash) : code) || fullName.toLowerCase();
  const levelRaw = dash >= 0 ? code.slice(dash + 1) : '';
  const suffix = fullName.match(/\s+(NS\s*(?:IV|III|II|I|[1-4]))$/i);
  const levelLabel = levelRaw ? levelRaw.toUpperCase() : suffix ? suffix[1].replace(/\s+/g, '').toUpperCase() : null;
  const baseName = (levelRaw
    ? (fullName.replace(new RegExp(`\\s*${levelRaw}\\s*$`, 'i'), '').trim() || fullName)
    : fullName).replace(/\s+NS\s*(IV|III|II|I|[1-4])$/i, '').trim() || fullName;
  return { baseName, baseCode, levelLabel };
}

/**
 * Is `given` (an option's text, or a letter) the right answer? Kept for the
 * grading tests and any caller holding a raw bank question. Resolution is the
 * shared one (utils/practiceCards.resolveCorrectIndex): answer text first,
 * then a letter, then a 1-based number. An unresolvable key is never "right".
 */
export function isQuizAnswerCorrect(question: any, given: string | undefined): boolean {
  if (given == null || given === '') return false;
  const options: string[] = (question.options ?? question.choices ?? []).map(String);
  const raw = String(question.answer ?? question.correct_answer ?? question.correctAnswer ?? '').trim();
  if (!raw) return false;
  const idx = resolveCorrectIndex(raw, options);
  if (idx < 0) return false;
  return normKey(given) === normKey(options[idx]) || normKey(given) === normKey(raw);
}

type Entry = {
  scope: ResolvedScope;
  pool: SessionItem[];
  origin: 'handoff' | 'browse';
  from?: PracticeHandoff['from'];
};
type Session = { id: number; deck: SessionItem[]; mode: SessionMode };
type Result = { log: Array<LogEntry | null>; reason: FinishReason };

const stemOf = (q: SessionItem) => q?.question ?? '';

/** Freezes crowd-difficulty order once per mounted session (Adaptive Engine 3b). */
function SessionShell(props: Omit<React.ComponentProps<typeof PracticeRunner>, 'items'> & { deck: SessionItem[] }) {
  const { deck, ...rest } = props;
  const ordered = useCrowdOrderedQuestions(deck, stemOf);
  return <PracticeRunner items={ordered} {...rest} />;
}

export default function QuizzesScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const quizzesQ = usePracticeQuizzes();
  const coursesQ = useCourses();
  const { language, recordQuizAttempt, setFocusMode, isAuthenticated, recordReviewOutcome, setShowAuthModal } = useStore();
  const review = useStore((s) => s.review);
  const grade = useStore((s) => s.grade);
  const quizAttempts = useStore((s) => s.quizAttempts);
  const colors = useColors();
  const progress = useStore((s) => s.progress);
  const centerColumn = useContentContainerStyle('readable');
  const online = useOnline();
  const isCreole = language === 'ht';
  const t: Translate = useCallback((fr: string, ht: string) => (isCreole ? ht : fr), [isCreole]);
  const countOf = (n: number, fr: string, ht: string) => `${n} ${isCreole ? ht : fr + (n > 1 ? 's' : '')}`;

  const courses: any[] = useMemo(() => (Array.isArray(coursesQ.data) ? coursesQ.data : []), [coursesQ.data]);

  // ── The bank, as session items ─────────────────────────────────────────────
  const quizzes = useMemo(() => {
    const data = quizzesQ.data;
    return Array.isArray(data) ? data.filter((q: any) => (q.questions?.length ?? 0) > 0) : [];
  }, [quizzesQ.data]);
  const quizItems = useMemo(
    () => quizzes.map((q: any) => ({
      id: String(q.id),
      unit: q.unit as string | undefined,
      title: String(q.title ?? ''),
      subject: String(q.subject ?? ''),
      items: (q.questions ?? []).map(itemFromQuizQuestion).filter((x: SessionItem | null): x is SessionItem => !!x),
      quiz: q,
    })),
    [quizzes],
  );
  const allItems = useMemo(() => {
    const seen = new Set<string>();
    const out: SessionItem[] = [];
    for (const q of quizItems) for (const it of q.items) {
      if (it.id && seen.has(it.id)) continue;
      if (it.id) seen.add(it.id);
      out.push(it);
    }
    return out;
  }, [quizItems]);

  // ── Browse drill: Subject (baseName) → Level (code) → Chapters ─────────────
  type QuizLevel = { levelLabel: string | null; name: string; code: string; groups: typeof quizItems; questionCount: number };
  type QuizSubject = { baseName: string; baseCode: string; levels: QuizLevel[]; questionCount: number };
  const subjectGroups = useMemo<QuizSubject[]>(() => {
    const bases = new Map<string, { baseName: string; baseCode: string; levels: Map<string, QuizLevel> }>();
    for (const g of quizItems) {
      const { baseName, baseCode, levelLabel } = subjectParts(g.quiz);
      const bKey = baseName.toLowerCase();
      let base = bases.get(bKey);
      if (!base) { base = { baseName, baseCode, levels: new Map() }; bases.set(bKey, base); }
      const lKey = String(g.subject || levelLabel || baseName).toLowerCase();
      let lvl = base.levels.get(lKey);
      if (!lvl) { lvl = { levelLabel, name: subjectNameOf(g.quiz), code: g.subject, groups: [], questionCount: 0 }; base.levels.set(lKey, lvl); }
      lvl.groups.push(g);
      lvl.questionCount += g.items.length;
    }
    return Array.from(bases.values())
      .map((b) => {
        const levels = Array.from(b.levels.values()).sort((a, c) => a.name.localeCompare(c.name, 'fr'));
        return { baseName: b.baseName, baseCode: b.baseCode, levels, questionCount: levels.reduce((s, l) => s + l.questionCount, 0) };
      })
      .sort((a, c) => a.baseName.localeCompare(c.baseName, 'fr'));
  }, [quizItems]);

  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);
  const activeBase = useMemo(
    () => subjectGroups.find((b) => b.baseName.toLowerCase() === selectedSubject?.toLowerCase()) ?? null,
    [subjectGroups, selectedSubject],
  );
  // The subject's quiet accent: chapter progress bars only (Ted 12-28).
  const subjectAccentColor = useSubjectAccent(activeBase?.baseName);
  const activeLevel = useMemo(
    () => activeBase?.levels.find((l) => l.code === selectedLevel) ?? null,
    [activeBase, selectedLevel],
  );
  const levelChapters = useMemo<BrowseChapter[]>(
    () => (activeLevel ? chaptersFor(activeLevel.code, activeLevel.groups, findCourse(courses, activeLevel.code)) : []),
    [activeLevel, courses],
  );

  /** The level a subject opens on (r10: no level menu here): the level the
   *  caller passes (`route.params.level`, e.g. the Cours tab's "NSIV"), else
   *  the student's own grade. */
  const paramLevel: string | undefined = route.params?.level;
  const gradeLevel = useMemo(() => {
    const m: Record<string, string> = { NS1: 'NSI', NS2: 'NSII', NS3: 'NSIII', NS4: 'NSIV', POSTBAC: 'NSIV' };
    const fromParam = paramLevel ? String(paramLevel).replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';
    if (fromParam) return m[fromParam] ?? fromParam;
    return grade ? (m[grade] ?? null) : null;
  }, [grade, paramLevel]);
  const pickLevel = useCallback((b: QuizSubject): string | null => {
    if (b.levels.length === 0) return null;
    const mine = gradeLevel ? b.levels.find((l) => (l.levelLabel ?? '').replace(/[^A-Z]/gi, '').toUpperCase() === gradeLevel) : null;
    return (mine ?? b.levels[0]).code;
  }, [gradeLevel]);

  /** Drill straight to a course's chapter list. */
  const openLevelFor = useCallback((courseCode: string) => {
    const want = normalizeCourseCode(courseCode);
    for (const b of subjectGroups) {
      const lvl = b.levels.find((l) => normalizeCourseCode(l.code) === want);
      if (lvl) { setSelectedSubject(b.baseName); setSelectedLevel(lvl.code); return; }
    }
  }, [subjectGroups]);

  // Open on chapters: the course last practised, else the first subject that
  // has the student's own level, else the first subject.
  const defaulted = useRef(false);
  useEffect(() => {
    if (defaulted.current || selectedSubject || subjectGroups.length === 0) return;
    defaulted.current = true;
    let lastCode: string | null = null;
    let lastAt = 0;
    for (const [key, list] of Object.entries(quizAttempts ?? {})) {
      if (!key.startsWith('bank:') || !Array.isArray(list)) continue;
      for (const a of list) {
        const at = Number(a?.date) || 0;
        if (at > lastAt) { lastAt = at; lastCode = key.slice(5).split('|')[0] || null; }
      }
    }
    if (lastCode) {
      const want = normalizeCourseCode(lastCode);
      for (const b of subjectGroups) {
        const lvl = b.levels.find((l) => normalizeCourseCode(l.code) === want);
        // A level passed by the caller wins over the one last practised.
        if (lvl) { setSelectedSubject(b.baseName); setSelectedLevel(paramLevel ? pickLevel(b) : lvl.code); return; }
      }
    }
    const withMine = gradeLevel
      ? subjectGroups.find((b) => b.levels.some((l) => (l.levelLabel ?? '').replace(/[^A-Z]/gi, '').toUpperCase() === gradeLevel))
      : null;
    const first = withMine ?? subjectGroups[0];
    setSelectedSubject(first.baseName);
    setSelectedLevel(pickLevel(first));
  }, [subjectGroups, selectedSubject, quizAttempts, gradeLevel, pickLevel, paramLevel]);

  // Arriving again with another level (Cours tab switched): follow it.
  const lastParamLevel = useRef(paramLevel);
  useEffect(() => {
    if (paramLevel === lastParamLevel.current) return;
    lastParamLevel.current = paramLevel;
    if (paramLevel && activeBase) setSelectedLevel(pickLevel(activeBase));
  }, [paramLevel, activeBase, pickLevel]);

  // A subject chosen without a level (e.g. a stale handoff) still lands on chapters.
  useEffect(() => {
    if (activeBase && !activeLevel) setSelectedLevel(pickLevel(activeBase));
  }, [activeBase, activeLevel, pickLevel]);

  // ── Session state ──────────────────────────────────────────────────────────
  const [notice, setNotice] = useState<ResolvedScope | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [mode, setMode] = useState<SessionMode>('practice');
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [hubReview, setHubReview] = useState<ReviewScope | null>(null);
  const [quizLength, setQuizLength] = useState<number>(DEFAULT_QUIZ_LENGTH);
  const sessionSeq = useRef(0);

  const phase: 'browse' | 'entry' | 'taking' | 'results' = result ? 'results' : session ? 'taking' : entry ? 'entry' : 'browse';

  // Hide the floating tab bar outside the browse list so it never covers
  // « Commencer » / « Vérifier » / the result actions.
  useFocusEffect(
    useCallback(() => {
      setFocusMode(phase !== 'browse');
      return () => setFocusMode(false);
    }, [phase, setFocusMode]),
  );

  const openEntry = useCallback((scope: ResolvedScope, pool: SessionItem[], origin: Entry['origin'], from?: Entry['from'], wanted?: SessionMode) => {
    setNotice(null);
    setResult(null);
    setSession(null);
    setEntry({ scope, pool, origin, from });
    const canQuiz = scope.quizCount > 0;
    setMode(wanted === 'practice' || !canQuiz ? 'practice' : 'quiz');
  }, []);

  // ── Receiving a handoff (LJ-06) ────────────────────────────────────────────
  const [pendingHandoff, setPendingHandoff] = useState<PracticeHandoff | null>(null);
  const rawHandoff = route.params?.handoff ?? (route.params?.courseId ? { course: route.params.courseId } : null);
  const handoffKey = rawHandoff ? JSON.stringify(rawHandoff) : '';
  useEffect(() => {
    const h = readPracticeHandoff(rawHandoff);
    if (!h) return;
    setPendingHandoff(h);
    // Consumed: returning to this tab later must not reopen the same entry.
    navigation.setParams({ handoff: undefined, courseId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoffKey]);

  const dataReady = !quizzesQ.isLoading && !coursesQ.isLoading && !!quizzesQ.data;
  useEffect(() => {
    if (!pendingHandoff || !dataReady) return;
    const h = pendingHandoff;
    setPendingHandoff(null);
    const scope = resolvePracticeScope(h, courses, allItems);
    if (!scope) return;
    trackJourney('practice_handoff_opened', {
      from: h.from ?? null, status: scope.status, course: scope.course?.id ?? h.course, unit: scope.unit?.value ?? h.unit ?? null, mode: h.mode ?? null,
    });
    if (scope.status === 'ok') {
      openEntry(scope, itemsForScope(scope, allItems), 'handoff', h.from, h.mode);
    } else {
      setEntry(null); setSession(null); setResult(null);
      setNotice(scope);
      if (scope.courseCode) openLevelFor(scope.courseCode);
      else { defaulted.current = false; setSelectedSubject(null); setSelectedLevel(null); }
    }
  }, [pendingHandoff, dataReady, courses, allItems, openEntry, openLevelFor]);

  // ── Labels ─────────────────────────────────────────────────────────────────
  const subjectLabelOf = useCallback((scope: ResolvedScope): string => {
    const c = scope.course;
    if (c?.subject && c?.level) return displayCourseName(readableCourseMeta(`${c.subject} / ${c.level}`, isCreole));
    const code = String(scope.courseCode || '');
    const [subj, lvl] = code.split('-');
    return displayCourseName(readableCourseMeta([subj, lvl].filter(Boolean).join(' / '), isCreole));
  }, [isCreole]);
  const contextOf = useCallback((scope: ResolvedScope) => {
    // Whole-course scope: the header title IS the course name ("Quiz ·
    // Mathématiques NS I"), so a "Mathématiques · NS I" line would repeat it.
    if (scope.unit?.value === COURSE_WIDE) return '';
    const chapter = scope.unitIndex ? t(`Chapitre ${scope.unitIndex}`, `Chapit ${scope.unitIndex}`) : '';
    return [subjectLabelOf(scope), chapter].filter(Boolean).join(' / ');
  }, [subjectLabelOf, t]);

  // ── Starting, answering, finishing ─────────────────────────────────────────
  /** Start a session on `e` (the hub starts straight from a chapter row). */
  const launch = useCallback((e: Entry, m: SessionMode) => {
    const deck = buildDeck(e.pool, m, fisherYates, quizLength);
    if (deck.length === 0) return;
    sessionSeq.current += 1;
    setNotice(null);
    setEntry(e);
    setMode(m);
    setResult(null);
    setSession({ id: sessionSeq.current, deck, mode: m });
    const entry = e;
    trackJourney('practice_started', {
      mode: m, source: entry.origin, from: entry.from ?? null,
      course: entry.scope.course?.id ?? entry.scope.courseCode ?? null,
      unit: entry.scope.unit?.value ?? null, count: deck.length,
      scope: entry.scope.unit?.value === '*' ? 'course' : 'chapter',
    });
  }, [quizLength]);
  const start = useCallback((m: SessionMode) => { if (entry) launch(entry, m); }, [entry, launch]);

  const onAnswer = useCallback((item: SessionItem, _e: LogEntry, outcome: boolean | null) => {
    if (outcome == null) return; // ungraded: nothing learned, nothing stored
    logAnswerEvent(item.question, outcome);
    recordReviewOutcome(item.id, outcome, { subjectCode: item.subjectCode, unitNo: item.unitNo });
    recordQuizBankAnswer(item.id, outcome, { subjectCode: item.subjectCode, unitNo: item.unitNo }, 'quiz');
  }, [recordReviewOutcome]);

  const onFinish = useCallback((log: Array<LogEntry | null>, reason: FinishReason) => {
    if (!session || !entry) return;
    const slice = sessionSlice(session.deck, log, session.mode);
    const tl = tally(slice.items, slice.log);
    const answered = tl.total - tl.unanswered;
    if (session.mode === 'quiz' && answered > 0 && tl.scored > 0) {
      recordQuizAttempt(`bank:${entry.scope.courseCode}|${entry.scope.unit?.value}`, { score: tl.correct, total: tl.scored, date: Date.now() });
      if (tl.correct / tl.scored >= 0.6) success(); else warn();
    }
    trackJourney('practice_completed', {
      mode: session.mode, reason, total: tl.total, correct: tl.correct, incorrect: tl.incorrect,
      unanswered: tl.unanswered, ungraded: tl.ungraded,
    });
    // A finished practice advances its study-plan task (P0 validation P-2).
    // '*' (course-wide) only completes course-level tasks.
    const uid = useStore.getState().user?.uid;
    if (isAuthenticated && uid && answered > 0 && tl.scored > 0 && entry.scope.courseCode) {
      const unitVal = entry.scope.unit?.value;
      void recordPlanEvent(uid, {
        kind: 'practice',
        course: entry.scope.courseCode,
        unit: unitVal && unitVal !== '*' ? unitVal : null,
      }, Math.round((tl.correct / tl.scored) * 100));
    }
    setResult({ log, reason });
  }, [session, entry, recordQuizAttempt, isAuthenticated]);

  // ── Result state (computed every render; hooks stay unconditional) ────────
  const slice = session && result ? sessionSlice(session.deck, result.log, session.mode) : null;
  const reviewIds = useMemo(() => (slice ? reviewIdsOf(slice.items, slice.log) : []), [slice?.items, slice?.log]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirm = useReviewConfirmation(!!isAuthenticated && phase === 'results', reviewIds);
  const scopeIds = useMemo(() => new Set((entry?.pool ?? []).map((it) => it.id).filter(Boolean)), [entry]);
  const dueInScope = useMemo(() => dueQuestionIds(review).filter((id) => scopeIds.has(id)).length, [review, scopeIds]);

  const reviewScope = useMemo<ReviewScope | null>(() => {
    if (!entry) return null;
    const wide = entry.scope.unit?.value === '*';
    return {
      subjectCode: entry.scope.courseCode,
      unitNo: wide ? null : entry.scope.unit?.no ?? null,
      ids: Array.from(scopeIds),
      label: [subjectLabelOf(entry.scope), entry.scope.unit?.label].filter(Boolean).join(' / '),
      source: 'result',
    };
  }, [entry, scopeIds, subjectLabelOf]);

  const backToBrowse = useCallback(() => {
    const code = entry?.scope.courseCode;
    setResult(null); setSession(null); setEntry(null);
    if (code) openLevelFor(code);
  }, [entry, openLevelFor]);

  const goNextLesson = useCallback(() => {
    const course = entry?.scope.course;
    const next = entry?.scope.nextLesson;
    if (!course || !next) return;
    trackJourney('learning_next_action_selected', { action: 'next_lesson', source: 'practice_result' });
    const params = { courseId: course.id, courseName: course.name, lessonId: next.id };
    const state = navigation.getState?.();
    setResult(null); setSession(null); setEntry(null);
    if (state?.routeNames?.includes('CourseDetail')) {
      if (typeof navigation.popTo === 'function' && state.routes?.some((r: any) => r.name === 'CourseDetail')) navigation.popTo('CourseDetail', params);
      else navigation.navigate('CourseDetail', params);
    } else {
      navigation.navigate('Courses', { screen: 'CourseDetail', params, initial: false });
    }
  }, [entry, navigation]);

  // Back to the lesson only when the lesson really sits under us in this stack.
  const stackDepth = navigation.getState?.()?.routes?.length ?? 1;
  const canBackToLesson = entry?.origin === 'handoff' && entry?.from === 'lesson' && stackDepth > 1;

  // ── Render ─────────────────────────────────────────────────────────────────
  // Mounted only while open: Révision rebuilds cards from the full app data,
  // which the bank tab otherwise never needs to load.
  const reviewModal = reviewOpen ? (
    <ReviewSession visible onClose={() => setReviewOpen(false)} isCreole={isCreole} scope={phase === 'browse' ? hubReview : reviewScope} />
  ) : null;

  if (phase === 'taking' && session && entry) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <ExplainProvider>
          <SessionShell
            key={session.id}
            deck={session.deck}
            mode={session.mode}
            t={t}
            title={entry.scope.unit?.label || ''}
            context={contextOf(entry.scope)}
            onAnswer={onAnswer}
            onFinish={onFinish}
            onExit={() => { setSession(null); if (entry.origin === 'browse') setEntry(null); }}
            explainSurface="practice"
            // R6 (owner: "sizes too big"): the lesson sheet's compact look
            // (question 17, 52pt options, « Bonne réponse ! ») here too.
            compact
          />
        </ExplainProvider>
      </SafeAreaView>
    );
  }

  if (phase === 'results' && session && entry && result && slice) {
    const tl = tally(slice.items, slice.log);
    const poolSize = session.mode === 'quiz' ? countQuizzable(entry.pool) : entry.pool.length;
    const next = chooseNextAction({ dueInScope, hasNextLesson: !!entry.scope.nextLesson && entry.origin === 'handoff', poolSize }, tl);
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <ExplainProvider>
        <PracticeResult
          explainSurface={session.mode === 'quiz' ? 'quiz_result' : 'practice'}
          items={session.deck}
          log={result.log}
          mode={session.mode}
          stopped={result.reason === 'stopped'}
          t={t}
          title={entry.scope.unit?.label || ''}
          context={contextOf(entry.scope)}
          signedIn={!!isAuthenticated}
          onSignIn={() => setShowAuthModal(true)}
          newErrors={reviewIds.length}
          confirm={confirm.state}
          onRecheck={confirm.recheck}
          next={next}
          nextLessonTitle={entry.scope.nextLesson?.title}
          dueInScope={dueInScope}
          actions={{
            onReview: () => { trackJourney('learning_next_action_selected', { action: 'review', source: 'practice_result' }); setReviewOpen(true); },
            onNextLesson: goNextLesson,
            onReplay: () => start(session.mode),
            onOtherChapter: backToBrowse,
          }}
          onCorrectionsOpened={(count) => trackJourney('correction_opened', { source: 'result', mode: session.mode, count })}
          onClose={canBackToLesson ? () => { setResult(null); setSession(null); setEntry(null); navigation.goBack(); } : backToBrowse}
        >
          {session.mode === 'quiz' && tl.scored > 0 && tl.total - tl.unanswered > 0 ? (
            <View style={{ gap: 12, marginTop: 8 }}>
              <BeatMyScoreCard title={`${subjectLabelOf(entry.scope)} / ${entry.scope.unit?.label || ''}`} score={tl.correct} total={tl.scored} variant="surface" source="quiz" />
              <DefiHandoffCard />
            </View>
          ) : null}
        </PracticeResult>
        </ExplainProvider>
        {reviewModal}
      </SafeAreaView>
    );
  }

  if (phase === 'entry' && entry) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <PracticeEntry
          scope={entry.scope}
          subjectLabel={subjectLabelOf(entry.scope)}
          mode={mode}
          quizLength={quizLength}
          onMode={setMode}
          signedIn={!!isAuthenticated}
          online={online}
          onSignIn={() => setShowAuthModal(true)}
          onStart={() => start(mode)}
          onChange={backToBrowse}
          onBackToLesson={canBackToLesson ? () => { setEntry(null); navigation.goBack(); } : undefined}
          t={t}
        />
      </SafeAreaView>
    );
  }

  // Browse — with a handoff still resolving, the skeleton holds the place: the
  // screen never claims "0 questions" while the bank loads.
  if (quizzesQ.isLoading || (pendingHandoff && !dataReady)) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        {/* Design pass 12-28: title, the two switches, then chapter rows. */}
        <SkeletonGroup label={t('Chargement des questions…', 'N ap chaje kesyon yo…')} style={{ paddingHorizontal: 20, paddingTop: 20 }}>
          <Skeleton width={180} height={28} radius={4} />
          <View style={{ flexDirection: 'row', gap: 24, marginTop: 20 }}>
            <Skeleton width={44} height={17} radius={4} />
            <Skeleton width={40} height={17} radius={4} />
          </View>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 20, marginBottom: 8 }}>
            {[96, 72, 64, 80].map((w, i) => <Skeleton key={i} width={w} height={15} radius={4} />)}
          </View>
          <SkeletonRows rows={6} icon={false} value />
        </SkeletonGroup>
      </SafeAreaView>
    );
  }
  if (quizzesQ.isError && quizzes.length === 0) {
    return (
      <ErrorState
        title={t('Les questions n’ont pas pu être chargées', 'Kesyon yo pa t ka chaje')}
        onRetry={() => quizzesQ.refetch()}
      />
    );
  }

  const noticeView = notice ? (
    <ScopeNotice
      scope={notice}
      courseLabel={String(notice.course?.name || notice.courseCode || '')}
      onCourseWide={notice.course ? () => {
        const wide = courseWideScope(notice);
        openEntry(wide, itemsForScope(wide, allItems), 'handoff');
      } : undefined}
      t={t}
    />
  ) : null;

  const offlineLine = online === false ? (
    <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 12 }]}>
      {t('Hors ligne', 'San rezo')}
    </Text>
  ) : null;

  // ── Browse (web /practice): subjects as tabs, the mode chosen once at the
  // top, chapters as one sheet of rows with a mastery bar and one text action,
  // and the errors to review in the one fill with the screen's one primary.
  const dueAll = dueQuestionIds(review).length;
  const activeCourse = activeLevel ? findCourse(courses, activeLevel.code) : undefined;
  const unitLessons = new Map<number, string[]>();
  for (const m of (Array.isArray(activeCourse?.modules) ? activeCourse.modules : [])) {
    const n = Number(m?.unit_no || m?.order);
    if (Number.isFinite(n) && n > 0) unitLessons.set(n, (m?.lessons || []).map((l: any) => l?.id).filter(Boolean));
  }
  const dueIds = new Set(dueQuestionIds(review));
  const courseItemIds = new Set(levelChapters.flatMap((ch) => ch.items.map((it) => it.id)).filter(Boolean));
  const courseDue = Array.from(courseItemIds).filter((id) => dueIds.has(id)).length;
  const chapterDue = (ch: BrowseChapter) => ch.items.filter((it) => it.id && dueIds.has(it.id)).length;
  const weakest = levelChapters
    .map((ch) => ({ ch, due: chapterDue(ch) }))
    .filter((x) => x.due > 0)
    .sort((a, b) => b.due - a.due)[0] ?? null;
  const courseName = activeLevel
    ? displayCourseName(readableCourseMeta(`${activeBase?.baseName ?? ''} / ${activeLevel.levelLabel ?? ''}`, isCreole))
    : '';

  const openChapter = (ch: BrowseChapter) => {
    tapLight();
    setNotice(null);
    const scope = scopeForChapter(ch, courses, allItems);
    const m: SessionMode = mode === 'quiz' && scope.quizCount > 0 ? 'quiz' : 'practice';
    launch({ scope, pool: ch.items, origin: 'browse' }, m);
  };
  const openCourseReview = () => {
    tapLight();
    trackJourney('learning_next_action_selected', { action: 'review', source: 'quiz_tab' });
    setHubReview(activeLevel ? {
      subjectCode: activeLevel.code, unitNo: null, ids: Array.from(courseItemIds).filter((id) => dueIds.has(id)),
      label: courseName, source: 'practice_hub',
    } : null);
    setReviewOpen(true);
  };
  const openAllReview = () => {
    tapLight();
    trackJourney('learning_next_action_selected', { action: 'review', source: 'quiz_tab' });
    setHubReview(null);
    setReviewOpen(true);
  };

  // The standard back: ink-blue chevron + the parent screen's name.
  const parentRoute = (() => {
    const st = navigation.getState?.();
    const routes = st?.routes ?? [];
    const i = typeof st?.index === 'number' ? st.index : routes.length - 1;
    return routes[i - 1];
  })();
  const backLabel = (() => {
    const name = parentRoute?.name as string | undefined;
    if (name === 'CourseDetail') return displayCourseName(String(parentRoute?.params?.courseName || '')) || t('Cours', 'Kou');
    if (name && name.startsWith('Exam')) return t('Examens', 'Egzamen');
    if (name === 'OfflinePacks') return t('Hors ligne', 'San rezo');
    return t('Cours', 'Kou');
  })();

  const chevron = <Icon as={ChevronRight} color={colors.faint} size="md" />;
  const fadeFrom = /^#[0-9a-f]{6}$/i.test(colors.bg) ? `${colors.bg}00` : 'transparent';
  // The row's number is Home's number: every due error (dueQuestionIds), so
  // the two screens never disagree. It opens this course's errors when they
  // are all of them, the whole Révision otherwise.
  const reviewCount = dueAll;
  const reviewIsCourse = courseDue > 0 && courseDue === dueAll;
  // The errors row's subline, from the same places Home reads: the chapter,
  // or "3 chapitres" when there are several (r7).
  const reviewSubline = reviewPlacesLine(
    reviewPlaces(dueQuestionIds(review), review as any, courses, (c: any) => displayCourseName(c?.name ?? ''), (code: string) => practicePackLabel(code).title),
    t,
  );

  // The Exams tab holds the OfflinePacks route on every grade's stack.
  const offlineButton = (
    <OfflinePacksHeaderButton
      kind="practice"
      onPress={() => navigation.navigate('Exams', { screen: 'OfflinePacks', params: { kind: 'practice' }, initial: false })}
    />
  );

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {reviewModal}
      <ScrollView
        className="flex-1"
        refreshControl={<RefreshControl refreshing={quizzesQ.isFetching} onRefresh={quizzesQ.refetch} />}
        contentContainerStyle={[{ paddingBottom: 120 }, centerColumn]}
      >
        {/* Gate the back arrow on THIS stack's depth, not canGoBack(): canGoBack()
            also counts the parent tab navigator's history, so it stays true when
            this screen is its stack's only route (the Quiz tab) and the arrow then
            threw Quiz-primary students out to Accueil. */}
        {/* r11: "Hors ligne" is an ink-blue download glyph at the top right
            of the header (on the back row when there is one, else on the
            title row) — no longer a row in the topic list. */}
        {stackDepth > 1 ? (
          <SubpageHeader crumb={backLabel} onBack={() => { tapLight(); navigation.goBack(); }} right={offlineButton} title={t('S’entraîner', 'Antrene')} />
        ) : null}

        {/* The title alone (r10: no level menu — the level comes from the
            caller or the student's grade). */}
        {stackDepth > 1 ? null : (
          // Tab root (Quiz-primary students): the 28pt tab-root title.
          <View style={{ paddingHorizontal: 20, paddingTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={[typeScale.pageTitle, { color: colors.ink }]}>{t('S’entraîner', 'Antrene')}</Text>
            <View style={{ marginRight: -10 }}>{offlineButton}</View>
          </View>
        )}

        {/* r10: the mode is the first-level switch (17, bd Tabs) with the
            content-width hairline under it, like Cours and Examens. */}
        <View accessibilityRole="tablist" style={{ marginHorizontal: 20, marginTop: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
          <Tabs<SessionMode>
            items={[
              { key: 'practice', label: t('Libre', 'Lib') },
              { key: 'quiz', label: t('Quiz', 'Kwiz') },
            ]}
            value={mode}
            onChange={(k) => { if (k !== mode) { tapLight(); setMode(k); } }}
            style={{ marginBottom: -1 }}
            size={15}
          />
        </View>
        {mode === 'quiz' ? (
          <View style={{ paddingHorizontal: 20, marginTop: 4, flexDirection: 'row' }}>
            <View accessibilityRole="radiogroup" accessibilityLabel={t('Nombre de questions', 'Kantite kesyon')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {QUIZ_LENGTHS.map((n) => {
                const on = quizLength === n;
                return (
                  <Pressable key={n} onPress={() => { tapLight(); setQuizLength(n); }} accessibilityRole="radio"
                    accessibilityState={{ checked: on }} accessibilityLabel={questionsLabel(n, t)}
                    style={{ minHeight: 44, minWidth: 30, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 15, color: on ? colors.ink : colors.muted, fontVariant: ['tabular-nums'], paddingBottom: 2, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {subjectGroups.length === 0 ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
            {noticeView}
            <EmptyState
              inline
              Icon={ListChecks}
              title={t('Aucune question pour le moment', 'Pa gen kesyon pou kounye a')}
              ctaLabel={t('Actualiser', 'Aktyalize')}
              onCta={() => quizzesQ.refetch()}
            />
          </View>
        ) : (
          <>
            {/* r10: subjects are the second-level switch (15, bd Segmented),
                r11: 12pt under the mode; their hairline opens the list (r8). */}
            <View style={{ marginTop: 12, marginHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: -1 }} contentContainerStyle={{ paddingRight: 36 }}>
              <Segmented<string>
                items={subjectGroups.map((b) => ({ key: b.baseName, label: subjectTabLabel(b.baseName, isCreole) }))}
                value={activeBase?.baseName ?? ''}
                onChange={(k) => {
                  const b = subjectGroups.find((x) => x.baseName === k);
                  if (!b) return;
                  tapLight();
                  setNotice(null);
                  setSelectedSubject(b.baseName);
                  setSelectedLevel(pickLevel(b));
                }}
                style={{ paddingTop: 4 }}
              />
            </ScrollView>
            {/* Tabs past the edge fade out instead of being cut mid-word. */}
            <LinearGradient
              pointerEvents="none"
              colors={[fadeFrom, colors.bg]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ position: 'absolute', right: 0, top: 0, bottom: 1, width: 36 }}
            />
            </View>

            <View style={{ paddingHorizontal: 20 }}>
              {noticeView ? <View style={{ marginTop: 14 }}>{noticeView}</View> : null}
              {offlineLine ? <View style={{ marginTop: 14 }}>{offlineLine}</View> : null}

              {activeLevel && levelChapters.length === 0 ? (
                <EmptyState
                  inline
                  icon={<SubjectIcon subject={activeBase?.baseName} size={28} />}
                  title={t('Pas encore de questions ici', 'Poko gen kesyon la a')}
                />
              ) : null}

              {/* Errors to review — the screen's one tonal block (direction A):
                  the count is the number that matters here. */}
              {reviewCount > 0 ? (
                <HeroBlock
                  style={{ marginTop: 16, marginBottom: 8 }}
                  onPress={reviewIsCourse ? openCourseReview : openAllReview}
                  accessibilityLabel={reviewIsCourse
                    ? t(`Revoir mes erreurs, ${dueAll} à revoir`, `Revize erè m yo, ${dueAll} pou revize`)
                    : t(`Ouvrir ma Révision, ${dueAll} à revoir`, `Louvri Revizyon mwen, ${dueAll} pou revize`)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Label>{t(dueAll > 1 ? 'Erreurs à revoir' : 'Erreur à revoir', 'Erè pou revize')}</Label>
                      <StatNumber value={dueAll} size={28} style={{ marginTop: 2 }} />
                      {reviewSubline || (reviewIsCourse && weakest) ? (
                        <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{reviewSubline || weakest?.ch.title}</Text>
                      ) : null}
                    </View>
                    <Icon as={RotateCcw} color={colors.azure} size="lg" />
                    <Icon as={ChevronRight} color={colors.faint} size="md" />
                  </View>
                </HeroBlock>
              ) : null}

              {levelChapters.length > 0 ? (
                // r8: the list starts right under the subject tabs — their
                // hairline is its top rule (no empty band, no second rule).
                <Sheet style={{ borderTopWidth: 0 }}>
                  {levelChapters.map((ch, i) => {
                    const n = ch.items.length;
                    const lessons = ch.unitNo != null ? unitLessons.get(ch.unitNo) ?? [] : [];
                    const mastery = isAuthenticated && lessons.length ? summarize(lessons, progress as ProgressMap) : null;
                    const started = !!mastery && mastery.started > 0;
                    const due = chapterDue(ch);
                    const blockedQuiz = mode === 'quiz' && n > 0 && countQuizzable(ch.items) === 0;
                    const act = started ? t('Continuer', 'Kontinye') : t('Commencer', 'Kòmanse');
                    const dueLabel = due > 0 ? t(`${due} à revoir`, `${due} pou revize`) : '';
                    const metaParts = [n ? questionsLabel(n, t) : t('Bientôt', 'Talè'), dueLabel]
                      .filter(Boolean);
                    // r8: for guests a bare "10 questions" carries no progress —
                    // drop it (single-line 52pt row); keep the line when it
                    // says something about the student.
                    const meta = !isAuthenticated && n > 0 && !dueLabel && !started ? '' : metaParts.join(' / ');
                    return (
                      <Pressable
                        key={ch.key}
                        onPress={n > 0 && !blockedQuiz ? () => openChapter(ch) : undefined}
                        disabled={n === 0 || blockedQuiz}
                        accessibilityRole="button"
                        accessibilityLabel={`${act} / ${t('Chapitre', 'Chapit')} ${ch.unitNo ?? i + 1}, ${ch.title}, ${metaParts.join(' / ')}${started ? `, ${mastery!.points} % ${t('maîtrisé', 'metrize')}` : ''}`}
                      >
                        {({ pressed }) => (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: meta ? 60 : 52, paddingVertical: meta ? 10 : 8, borderBottomWidth: i === levelChapters.length - 1 ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }}>
                            <Text style={{ width: 28, fontFamily: fonts.medium, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{String(ch.unitNo ?? i + 1)}</Text>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: n ? colors.ink : colors.muted }}>{ch.title}</Text>
                              {/* "1 à revoir" muted like the rest of the line (r6): red is only for a wrong answer. */}
                              {meta ? (
                                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>
                                  {meta}
                                </Text>
                              ) : null}
                            </View>
                            {/* Mastery as data on the right: % in ink over a 3pt bar. */}
                            {started && n > 0 ? (
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{mastery!.points} %</Text>
                                <MiniBar value={mastery!.points} width={56} color={subjectAccentColor} style={{ marginTop: 5 }} />
                              </View>
                            ) : null}
                            {n > 0 ? (
                              blockedQuiz ? (
                                <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, maxWidth: 90, textAlign: 'right' }}>{t('Pas de quiz ici', 'Pa gen kwiz isit')}</Text>
                              ) : chevron
                            ) : null}
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </Sheet>
              ) : null}

            </View>
          </>
        )}
      </ScrollView>

    </SafeAreaView>
  );
}
