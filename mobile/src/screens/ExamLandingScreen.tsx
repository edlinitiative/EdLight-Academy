/**
 * Examens tab root = Mon Bac (Ted, 2026-12-29: "someone in NS4 shouldn't see
 * the 9th grade exam"). The student's own exam, from the class (utils/monBac
 * resolveMyExam): Bac {série} / 9ᵉ AF / Concours {école}. Compact (Ted,
 * 2026-12-29: "less of a long read", ~1.5 screens). Order:
 *   fixed title (the standing folds into a line beside it on scroll)
 *   resume row  ·  (a) where you stand  ·  4 shortcuts (Examen blanc, Mes
 *   erreurs, Chapitres clés, Hors ligne)  ·  (b) week strip + the tapped
 *   day's line  ·  (d) Matières rail (Tout voir = full list sheet)  ·
 *   (e) Annales year chips  ·  quiet "Autres examens" link.
 * Below the first national exam (7ᵉ–8ᵉ, NS I–III, no class yet) the page is
 * "light": shortcuts + (d) + (e), Quiz rapides as the primary. The title opens
 * the setup sheet (asked once when class / filière / school is missing).
 * Every other level's papers moved to OtherExamsScreen.
 */
import React from 'react';
import { View, Text, TouchableOpacity, Animated, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useScrollToTop, useFocusEffect, useRoute, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { X, History, Zap, ChevronDown, GraduationCap } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import {
  ProgressRing, ValueRow, ActionBar, actionBarSpace, TextLink, Press, IconButton, metaLine, SECTION_GAP, META_SEP,
} from '../components/bd';
import { Skeleton, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useToday } from '../hooks/useToday';
import { useTodayFocus } from '../hooks/useTodayFocus';
import { useMonBac } from '../hooks/useMonBac';
import { DAILY_PRACTICE_ENABLED } from '../utils/dailyPractice';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeLevel, normalizeYear, normalizeExamTitle, subjectDisplayName } from '../utils/examUtils';
import { useReduceMotion } from '../utils/motion';
import { dueQuestionIds, dueExamQuestionIds, dueReviewCount as countDueReviews } from '../utils/review';
import { prepareExamReview, usePracticeRunner, currentLevelId } from '../hooks/usePracticeSessions';
import ReviewSession from '../components/ReviewSession';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import type { LastActivity } from '../contexts/store';
import { isOtherAccountDraft } from '../../../shared/examDraft';
import StandingBlock from '../components/monbac/StandingBlock';
import WeekPlan from '../components/monbac/WeekPlan';
import { durationLabel } from '../components/monbac/MockRow';
import SubjectRows from '../components/monbac/SubjectRows';
import SubjectRail from '../components/monbac/SubjectRail';
import ShortcutRow from '../components/monbac/ShortcutRow';
import AnnalesList from '../components/monbac/AnnalesList';
import MonBacSheet from '../components/monbac/MonBacSheet';
import FrequentChaptersSheet from '../components/monbac/FrequentChaptersSheet';
import MonBacSetupSheet from '../components/monbac/MonBacSetupSheet';
import { compactStanding, tileValue } from '../components/monbac/monBacView';
import { subjectUnitRule } from '../utils/monBac';
import { useSavedQuestions } from '../hooks/useSavedQuestions';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { compositionMeta } from '../utils/bacBlanc';
import { msLabel } from '../components/bacblanc/format';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamLanding'>;

// ─── "Continuer" (unfinished exam) ──────────────────────────────────────────
//
// WHICH SIGNAL, AND WHY — three candidates exist for "started but not
// submitted"; we use the local AsyncStorage draft mirror that ExamTakeScreen
// writes:
//
//   1. `edlight-exam-draft-<examId>` (AsyncStorage)  ← CHOSEN
//      ExamTakeScreen's `flushDraft()` writes this on a 10s timer, on blur /
//      unmount, and on AppState background — but ONLY while `phase ===
//      'questions'`, so its mere existence means the student actually started
//      answering, not just opened the overview. `doSubmit()` removes the key,
//      so it is also self-clearing on submit. It carries `updated_at_ms`,
//      which is what makes "the most recent one" answerable, and it is local:
//      no network, no auth, no flicker, works offline and for guests.
//
//   2. `users/{uid}/examAttempts/{examId}.status === 'in_progress'` (Firestore)
//      Authoritative and cross-device, but finding "the most recent" needs a
//      whole collection query (no helper exists in services/examAttempts.ts,
//      which only reads one doc by id), costs a network round-trip on every
//      tab visit, and is unavailable to signed-out students. ExamTakeScreen
//      itself already treats the local mirror as the newer/truer copy when the
//      two disagree (an app kill can lose the debounced Firestore write).
//
//   3. `lastActivity` in contexts/store.ts
//      Wrong shape for this feature: it is a single slot for ANY activity
//      type, so opening one lesson overwrites the exam — exactly the loss the
//      feedback is about. It IS a good metadata cache though, so we use it as
//      the title/level fallback when the catalog lookup can't resolve the id.
/** Taller bottom fade than the ActionBar default, so the last Matières row
 *  dissolves under the bar instead of being cut (R14). */
const EXAMS_FADE = 56;
/** The ramp under the fixed header (MB4: no glyph sliced at the header's edge). */
const HEADER_FADE = 20;
const EXAM_DRAFT_PREFIX = 'edlight-exam-draft-';
const CONTINUE_DISMISS_KEY = 'edlight-exam-continue-dismissed';

// Raw catalog `level` / `niveau` strings → this stack's ExamTake route level.
// Mirrors ExamBrowserScreen's LEVEL_FILTER_MAP (module-local there, so it can't
// be imported); keep the two in sync.
const LEVEL_FILTER_MAP: Record<string, string[]> = {
  terminale: ['baccalaureat', 'bac', 'terminale'],
  '9e': ['9eme', '9ème', '9e', 'neuvieme', 'neuvième'],
  university: ['universite', 'université', 'university'],
};

type ResumableExam = {
  examId: string;
  /** ExamTake requires a level param, so this is always resolved to something. */
  level: string;
  title: string;
  /** "Bac · Juillet 2022" — enough to recognise which exam this is. */
  context: string;
  answered: number;
  /** Questions in the paper, from the catalog index (0 = unknown). */
  total: number;
  updatedAt: number;
};

function relativeWhen(ms: number, isCreole: boolean): string {
  const diff = Date.now() - ms;
  if (!ms || diff < 0) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return isCreole ? 'kounye a' : "à l'instant";
  if (mins < 60) return isCreole ? `${mins} min pase` : `il y a ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isCreole ? `${hrs} è pase` : `il y a ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return isCreole ? `${days} jou pase` : `il y a ${days} j`;
}

/**
 * Newest unfinished exam, or null. Resolves entirely from cached local data in
 * the common case (draft mirror + AsyncStorage-cached catalog index).
 */
async function findResumableExam(
  fallbackLevel: string,
  lastActivity: LastActivity | null,
  uid?: string | null,
): Promise<ResumableExam | null> {
  let keys: readonly string[] = [];
  try {
    keys = await AsyncStorage.getAllKeys();
  } catch {
    return null;
  }
  const draftKeys = keys.filter((k) => k.startsWith(EXAM_DRAFT_PREFIX));
  if (draftKeys.length === 0) return null;

  let best: { examId: string; answered: number; updatedAt: number } | null = null;
  try {
    for (const [key, raw] of await AsyncStorage.multiGet(draftKeys)) {
      if (!raw) continue;
      let draft: any;
      try { draft = JSON.parse(raw); } catch { continue; }
      // Only `in_progress` counts; a submitted exam belongs on the results screen.
      if (!draft || draft.status !== 'in_progress') continue;
      // Another account's paper on this shared phone is not this student's.
      if (isOtherAccountDraft(draft, uid)) continue;
      const examId = key.slice(EXAM_DRAFT_PREFIX.length);
      if (!examId) continue;
      const updatedAt = Number(draft.updated_at_ms) || 0;
      if (best && updatedAt <= best.updatedAt) continue;
      best = {
        examId,
        answered: draft.answers && typeof draft.answers === 'object' ? Object.keys(draft.answers).length : 0,
        updatedAt,
      };
    }
  } catch {
    return null;
  }
  if (!best) return null;

  // Dismissed? Only stays hidden while the draft is unchanged — answering more
  // questions bumps `updated_at_ms` and brings the card back.
  try {
    const raw = await AsyncStorage.getItem(CONTINUE_DISMISS_KEY);
    if (raw) {
      const dismissed = JSON.parse(raw);
      if (dismissed?.examId === best.examId && Number(dismissed.ts) >= best.updatedAt) return null;
    }
  } catch { /* ignore corrupt value */ }

  // Metadata. The draft mirror stores answers only, so titles come from the
  // slim catalog index (AsyncStorage-cached, so usually no network).
  let title = '';
  let context = '';
  let level = fallbackLevel;
  let total = 0;
  try {
    const entry = (await fetchCatalogIndex()).find(
      (e: any) => String(e?.exam_id ?? e?.id ?? '') === best!.examId,
    );
    if (entry) {
      total = Number(entry._questionCount) || 0;
      title = normalizeSubject(entry.subject ?? '') || normalizeExamTitle(entry) || '';
      const rawLevel = String(entry.level ?? entry.niveau ?? '');
      const { session, year } = normalizeYear(entry.year);
      context = metaLine(normalizeLevel(rawLevel), session || (year ? String(year) : ''));
      const lvl = rawLevel.toLowerCase();
      const match = Object.entries(LEVEL_FILTER_MAP).find(([, needles]) => needles.some((n) => lvl.includes(n)));
      if (match) level = match[0];
    }
  } catch { /* offline / cold cache — fall through to lastActivity */ }

  // Fallback metadata: `lastActivity` still holds this exam's title when it was
  // the most recent thing the student touched.
  if (lastActivity?.type === 'exam' && lastActivity.path === best.examId) {
    if (!title) title = lastActivity.title;
    if (!context && lastActivity.subtitle) context = lastActivity.subtitle;
    if (lastActivity.level) level = lastActivity.level;
  }

  return { ...best, level, total, title: title || 'Examen', context };
}

export default function ExamLandingScreen() {
  const navigation = useNavigation<Nav>();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  // Tapping the active tab scrolls this screen back to the top.
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const { language, lastActivity } = useStore();
  const uid = useStore((s) => s.user?.uid ?? null);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const vm = useMonBac();
  const { exam, standing } = vm;
  const own = exam.own;
  // The paper list's filter for this exam: the série, or the school.
  const scopeParam = exam.kind === 'bac' && exam.track ? { track: exam.track }
    : exam.kind === 'concours' && exam.school ? { school: exam.school } : {};

  // ── Setup sheet: once for what is missing, then from the title ───────────
  const focused = useIsFocused();
  const [sheet, setSheet] = React.useState<null | 'auto' | 'hand'>(null);
  React.useEffect(() => {
    if (focused && vm.setup.autoOpen && sheet == null) setSheet('auto');
  }, [focused, vm.setup.autoOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeSheet = () => { setSheet(null); vm.setup.markSeen(); };
  // The école visée is read from the phone: re-read it once the sheet saved.
  const doneSheet = () => { closeSheet(); vm.setup.refresh(); setTimeout(() => vm.setup.refresh(), 600); };
  const openSheet = () => { tapLight(); setSheet('hand'); };

  // ── Examen en cours (resume) ─────────────────────────────────────────────
  const [resume, setResume] = React.useState<ResumableExam | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      findResumableExam(exam.level, lastActivity, uid)
        .then((r) => { if (active) setResume(r); })
        .catch(() => { /* keep whatever is on screen */ });
      return () => { active = false; };
    }, [exam.level, lastActivity, uid]),
  );
  // A Bac blanc paper in progress resumes as a timed sitting (its own params),
  // and its row says the time left, not the answers.
  const bb = useBacBlanc();
  const bbRunning = resume && bb.view.mode === 'open'
    ? bb.view.papers.find((p) => p.state === 'running' && p.examId === resume.examId) ?? null : null;
  function continueExam(target: ResumableExam) {
    tapLight();
    const timed = bbRunning ? bb.resumeParams(bbRunning.subject) : null;
    if (timed) { navigation.navigate('ExamTake', timed); return; }
    navigation.navigate('ExamTake', { level: target.level, examId: target.examId, autostart: true });
  }
  const resumeMeta = React.useMemo(() => {
    if (!resume) return '';
    const answered = resume.answered > 0
      ? (resume.total > 0
        ? t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''} sur ${resume.total}`, `${resume.answered} repons sou ${resume.total}`)
        : t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''}`, `${resume.answered} repons`))
      : '';
    if (bbRunning) {
      const left = bbRunning.deadlineMs != null ? bbRunning.deadlineMs - Date.now() : bbRunning.remainingMs;
      return metaLine(t('Bac blanc', 'Bak blan'), left != null ? t(`reste ${msLabel(left, t, true)}`, `rete ${msLabel(left, t, true)}`) : '');
    }
    return metaLine(answered, relativeWhen(resume.updatedAt, isCreole));
  }, [resume, isCreole, bbRunning]); // eslint-disable-line react-hooks/exhaustive-deps
  function dismissResume(target: ResumableExam) {
    tapLight();
    AsyncStorage.setItem(CONTINUE_DISMISS_KEY, JSON.stringify({ examId: target.examId, ts: target.updatedAt })).catch(() => {});
    setResume(null);
  }
  const resumePct = resume && resume.total > 0 ? Math.min(100, Math.round((resume.answered / resume.total) * 100)) : null;

  // ── Today (the one shared start, R10/R12) ────────────────────────────────
  const cal = useStudyCalendar();
  const today = useToday(cal);
  const tk = today.today?.kind ?? null;
  const diagnosticFirst = tk === 'diagnostic' || tk === 'diagnostic-resume';
  // MB4 (2): one today, the same focus Home names ("Nombres complexes" / "Économie + 2 matières").
  const focus = useTodayFocus(today.today, cal.todayItem?.kind === 'practice' ? cal.todayItem.subject ?? null : null);
  const focusLabel = focus.kind === 'chapter' || focus.kind === 'mix' ? focus.label || null : null;
  const startTodayShared = () => { tapLight(); void today.start(navigation, { inExamsStack: true }); };
  const todayItem = cal.todayItem;
  const todayIsDone = todayItem && (todayItem.kind === 'mock' || todayItem.kind === 'bacBlanc') ? cal.isDone(todayItem.date) : !!cal.daily.done;

  // A tapped plan reminder opens today's item (App.tsx: plan-* → { startToday }).
  const startParam = (useRoute() as any).params?.startToday as number | undefined;
  const handledStart = React.useRef<number | undefined>(undefined);
  React.useEffect(() => {
    if (!startParam || handledStart.current === startParam || !todayItem || cal.daily.core.length === 0) return;
    handledStart.current = startParam;
    if (!todayIsDone) void today.start(navigation, { inExamsStack: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startParam, todayItem, cal.daily.core.length]);

  // ── Navigation ───────────────────────────────────────────────────────────
  const openPlan = () => { tapLight(); (navigation as any).navigate('StudyPlan'); };
  const openQuizzes = () => { tapLight(); navigation.navigate('Quizzes', undefined); };
  const openProgress = () => { tapLight(); navigation.navigate('ExamPreparation', undefined); };
  const openSubject = (subject: string) => { tapLight(); navigation.navigate('SubjectReadiness', { subject }); };
  const openYear = (year: string) => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, explicit: true, ...scopeParam, year }); };
  const openAll = () => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, explicit: true, ...scopeParam }); };
  const openOther = () => { tapLight(); navigation.navigate('OtherExams'); };
  const openMock = () => {
    if (!vm.mock) return;
    tapLight();
    navigation.navigate('ExamOverview', { level: exam.level, examId: vm.mock.examId });
  };
  const packs = usePackSummary('exam');
  const openOffline = () => { tapLight(); navigation.navigate('OfflinePacks', { kind: 'exam', level: exam.catalogLevel }); };

  // Bottom bar (R10): ONE start. Own exam: the shared today (Mesurer mon
  // niveau first, then the daily, Mon plan once done). Light mode: Quiz rapides.
  const hasDaily = DAILY_PRACTICE_ENABLED && own;
  const primaryKind: 'today' | 'quiz' | null = !today.today ? (own ? null : 'quiz')
    : diagnosticFirst ? 'today' : !hasDaily ? 'quiz' : 'today';

  const valueMode: 'estimate' | 'readiness' | 'none' = !own ? 'none' : standing.mode === 'estimate' ? 'estimate' : 'readiness';
  // MB4 (3): beside a /20 hero, subjects under 20 answers show a muted %;
  // the Matières sheet names that rule once, in its header.
  const pctRule = valueMode === 'estimate' && vm.subjects.some((x) => tileValue(x, 'estimate')?.unit === ' %')
    ? subjectUnitRule(t) : null;
  const scopeEmpty = !vm.loading.catalog && !vm.catalogFailed && vm.subjects.length === 0 && vm.annales.total === 0;

  // ── Shortcuts: Examen blanc, Mes erreurs, Chapitres clés, Hors ligne ──
  const review = useStore((s) => s.review);
  const dueIds = React.useMemo(() => dueQuestionIds(review), [review]);
  const dueExamIds = React.useMemo(() => dueExamQuestionIds(review), [review]);
  const dueCount = React.useMemo(() => countDueReviews(review), [review]);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const examReview = usePracticeRunner();
  // Same route as Home's review row: quiz-bank mistakes open the Révision
  // sheet (it has its own "Rien à réviser"); only past-exam mistakes → a set
  // of them in the take flow with immediate feedback.
  const openMistakes = () => {
    tapLight();
    if (dueIds.length > 0 || dueExamIds.length === 0) { setReviewOpen(true); return; }
    void examReview.run(prepareExamReview, (examId) => navigation.navigate('ExamTake', {
      level: currentLevelId(), examId, autostart: true, feedbackMode: 'immediate', paperName: t('Mes erreurs', 'Erè mwen yo'),
    }));
  };
  const [frequentOpen, setFrequentOpen] = React.useState(false);
  const startFrequent = ({ examId, level, title }: { examId: string; level: string; title: string }) => {
    setFrequentOpen(false);
    navigation.navigate('ExamTake', { level, examId, autostart: true, feedbackMode: 'immediate', paperName: title });
  };
  const [listOpen, setListOpen] = React.useState(false);
  // Phase 2: a Bac with a filière gets the timed série (Bac blanc hub);
  // 9e AF / concours keep the one-paper Examen blanc.
  const bacBlancOn = own && exam.kind === 'bac' && !!exam.track;
  const openBacBlanc = () => { tapLight(); navigation.navigate('BacBlanc', undefined); };
  const { count: savedCount } = useSavedQuestions();
  const openSaved = () => { tapLight(); navigation.navigate('SavedQuestions'); };
  const shortcuts = [
    ...(bacBlancOn ? [{
      key: 'bacBlanc' as const, label: t('Bac blanc', 'Bak blan'), onPress: openBacBlanc,
    }] : own && vm.mock ? [{
      key: 'mock' as const, label: t('Examen blanc', 'Egzamen blan'), onPress: openMock,
      accessibilityLabel: [t('Examen blanc', 'Egzamen blan'), subjectDisplayName(vm.mock.subject), vm.mock.year ? String(vm.mock.year) : '', durationLabel(vm.mock.minutes)].filter(Boolean).join(', '),
    }] : []),
    {
      key: 'mistakes' as const, label: t('Mes erreurs', 'Erè mwen yo'), onPress: openMistakes, count: dueCount, busy: examReview.busy,
      accessibilityLabel: dueCount > 0 ? t(`Mes erreurs, ${dueCount} à revoir`, `Erè mwen yo, ${dueCount} pou revize`) : t('Mes erreurs', 'Erè mwen yo'),
    },
    {
      key: 'saved' as const, label: t('À revoir', 'Pou revize'), onPress: openSaved, count: savedCount,
      accessibilityLabel: savedCount > 0 ? t(`À revoir, ${savedCount} questions`, `Pou revize, ${savedCount} kesyon`) : t('À revoir', 'Pou revize'),
    },
    { key: 'frequent' as const, label: t('Chapitres clés', 'Chapit kle'), accessibilityLabel: t('Chapitres clés', 'Chapit kle'), onPress: () => { tapLight(); setFrequentOpen(true); } },
    {
      key: 'offline' as const, label: t('Hors ligne', 'San entènèt'), onPress: openOffline,
      accessibilityLabel: [t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. '),
    },
  ];

  // The plan's Bac blanc day: "11 épreuves / 7 jours" before a session,
  // "4 / 11" + En cours during one.
  const bacBlancLine = !bacBlancOn ? null
    : bb.view.mode === 'open' && bb.view.hero.kind === 'count'
      ? { meta: `${bb.view.hero.done} / ${bb.view.hero.total}`, live: true }
      : bb.view.mode === 'open'
        ? { meta: `${bb.view.papers.filter((p) => p.state !== 'todo' && p.state !== 'running' && p.state !== 'noPaper').length} / ${bb.view.papers.filter((p) => p.state !== 'noPaper').length}`, live: true }
        : bb.composition ? { meta: compositionMeta(bb.composition.papers.length, t) } : null;

  // Five on one line: "Chapitres clés" would push the row past 350pt, so it
  // reads "Chapitres" there (VoiceOver and the sheet keep the full name).
  if (shortcuts.length >= 5) {
    const f = shortcuts.find((x) => x.key === 'frequent');
    if (f) f.label = t('Chapitres', 'Chapit');
  }

  // ── Collapsing header: the standing folds into one line beside the title ──
  // Scroll-linked opacity / translate only (native driver). Reduce Motion:
  // the compact line switches at the threshold with no fade or slide.
  const reduce = useReduceMotion();
  const scrollY = React.useRef(new Animated.Value(0)).current;
  const onScroll = React.useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
    [scrollY],
  );
  const [standingBox, setStandingBox] = React.useState<{ y: number; h: number } | null>(null);
  const onStandingLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setStandingBox((b) => (b && b.y === y && b.h === height ? b : { y, h: height }));
  };
  const compactRaw = own && standing.mode !== 'none' && !vm.loading.readiness ? compactStanding(standing, META_SEP) : '';
  // MB4 (3): the folded % carries its "≈" like the block it folds.
  const compact = compactRaw && standing.mode === 'readiness' && !compactRaw.startsWith('≈') ? `≈ ${compactRaw}` : compactRaw;
  // Fully folded once the block's lower half has gone under the header.
  const foldAt = standingBox ? standingBox.y + standingBox.h * 0.75 : 9999;
  const compactOpacity = reduce
    ? scrollY.interpolate({ inputRange: [foldAt - 1, foldAt], outputRange: [0, 1], extrapolate: 'clamp' })
    : scrollY.interpolate({ inputRange: [foldAt - 28, foldAt], outputRange: [0, 1], extrapolate: 'clamp' });
  const compactShift = reduce ? 0 : scrollY.interpolate({ inputRange: [foldAt - 28, foldAt], outputRange: [6, 0], extrapolate: 'clamp' });
  const standingOpacity = reduce || !standingBox ? 1
    : scrollY.interpolate({ inputRange: [standingBox.y - 8, standingBox.y + standingBox.h * 0.75], outputRange: [1, 0], extrapolate: 'clamp' });
  // At rest nothing is under the header, so the ramp only appears once scrolled.
  const headerFadeOpacity = scrollY.interpolate({ inputRange: [0, HEADER_FADE], outputRange: [0, 1], extrapolate: 'clamp' });
  const [columnW, setColumnW] = React.useState<number | undefined>(undefined);

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {/* Fixed header: the title is the exam (tap = change it); the standing
          folds into a compact line beside it on scroll. */}
      <View style={[{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.bg, zIndex: 1 }, centerColumn]}>
        <Press
          onPress={openSheet}
          accessibilityRole="button"
          accessibilityLabel={t(`${exam.title.fr}. Changer d’examen`, `${exam.title.ht}. Chanje egzamen`)}
          style={({ pressed }) => ({ flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.55 : 1 })}
        >
          <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>
            {t(exam.title.fr, exam.title.ht)}
          </Text>
          <ChevronDown color={colors.muted} size={16} strokeWidth={2} style={{ marginTop: 4 }} />
        </Press>
        <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }} pointerEvents="box-none">
          {compact ? (
            <Animated.View style={{ opacity: compactOpacity, transform: [{ translateY: compactShift as any }] }}>
              <Press onPress={standing.mode === 'countdown' ? undefined : openProgress} accessibilityRole="button" accessibilityLabel={compact}
                style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{compact}</Text>
              </Press>
            </Animated.View>
          ) : null}
        </View>
        <IconButton icon={History} color={colors.ink} edge="right" accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')}
          onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />
      </View>

      {/* MB4 (4): the header is an opaque band; content scrolling under it
          dissolves through a short ramp instead of being sliced at its edge. */}
      <View style={{ flex: 1 }}>
      <Animated.ScrollView
        alwaysBounceVertical={false}
        ref={scrollRef}
        className="flex-1"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[{ paddingBottom: actionBarSpace(insets.bottom) + EXAMS_FADE }, centerColumn]}
        showsVerticalScrollIndicator={false}
      >
        <View onLayout={(e) => setColumnW(e.nativeEvent.layout.width)} style={{ paddingHorizontal: 20 }}>
          {/* Examen en cours: ring, paper, Reprendre. */}
          {resume ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
              {resumePct != null ? <ProgressRing value={resumePct} size={40} label={`${resumePct}`} onSurface={false} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink }}>{resume.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{metaLine(resume.context, resumeMeta)}</Text>
              </View>
              <TextLink
                label={t('Reprendre', 'Kontinye')}
                accessibilityLabel={t(`Reprendre l'examen en cours : ${resume.title}`, `Kontinye egzamen an kou a: ${resume.title}`)}
                onPress={() => continueExam(resume)}
              />
              <TouchableOpacity
                onPress={() => dismissResume(resume)}
                accessibilityRole="button"
                accessibilityLabel={t('Ignorer cet examen en cours', 'Inyore egzamen an kou a')}
                style={{ width: 44, height: 44, marginRight: -13, alignItems: 'center', justifyContent: 'center' }}
              >
                <X color={colors.muted} size={18} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* No class yet (sheet dismissed): one row to choose it. */}
          {exam.missing.includes('grade') ? (
            <ValueRow icon={GraduationCap} title={t('Choisir ma classe', 'Chwazi klas mwen')} onPress={openSheet}
              accessibilityLabel={t('Choisir ma classe', 'Chwazi klas mwen')} last style={{ marginTop: 4, paddingVertical: 10, minHeight: 52 }} />
          ) : null}

          {/* (a) Where you stand: fades as it goes under the header. */}
          {own ? (
            vm.loading.readiness ? (
              <Skeleton width="100%" height={96} radius={CORNER} style={{ marginTop: 8 }} />
            ) : standing.mode !== 'none' ? (
              <Animated.View onLayout={onStandingLayout} style={{ marginTop: 8, opacity: standingOpacity as any }}>
                <StandingBlock standing={standing} kind={exam.kind} t={t} onPress={standing.mode === 'countdown' ? undefined : openProgress} />
              </Animated.View>
            ) : null
          ) : null}

          {/* Shortcuts, Explorer style. */}
          <ShortcutRow items={shortcuts} />

          {/* (b) This week: tap a day, read its one line. */}
          {own && vm.plan ? (
            <WeekPlan plan={vm.plan} ht={isCreole} t={t} onToday={startTodayShared} onPlan={openPlan} is9e={exam.kind === '9e'}
              todayFirst={diagnosticFirst && today.today ? { label: today.today.title, meta: today.today.meta, Icon: today.today.Icon } : null}
              todayLabel={focusLabel} todayDone={today.today ? focus.kind === 'done' : undefined}
              bacBlanc={bacBlancLine} onBacBlanc={bacBlancOn ? openBacBlanc : undefined} />
          ) : null}
        </View>

        {/* (d) Matières: rail of compact tiles. */}
        {vm.loading.catalog ? (
          <View style={{ paddingHorizontal: 20, marginTop: 28 + 34, flexDirection: 'row', gap: 10 }}>
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} width={132} height={96} radius={CORNER} />)}
          </View>
        ) : vm.catalogFailed && vm.subjects.length === 0 ? (
          <View style={{ paddingHorizontal: 20, marginTop: SECTION_GAP }}>
            <InlineError
              message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
              onRetry={vm.retryCatalog}
            />
          </View>
        ) : (
          <SubjectRail subjects={vm.subjects} mode={valueMode} target20={standing.target20} targetPct={standing.targetPct} t={t} onOpen={openSubject} onAll={() => { tapLight(); setListOpen(true); }} width={columnW != null ? columnW : undefined} />
        )}

        {/* (e) Annales chips, then Autres examens. */}
        {scopeEmpty ? (
          <View style={{ paddingHorizontal: 20 }}>
            <ValueRow title={t('Autres examens', 'Lòt egzamen')} onPress={openOther} last style={{ marginTop: 16 }} />
          </View>
        ) : !vm.loading.catalog ? (
          <AnnalesList annales={vm.annales} t={t} onYear={openYear} onAll={openAll} onOther={openOther} />
        ) : null}
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: HEADER_FADE, opacity: headerFadeOpacity }}>
        <LinearGradient colors={[colors.bg, isDark ? 'rgba(11,18,32,0)' : 'rgba(255,255,255,0)']} style={{ flex: 1 }} />
      </Animated.View>
      </View>

      <ActionBar
        fade={EXAMS_FADE}
        // MB2 (5): no "Mon plan" here, the week strip's header link is the page's one.
        primary={primaryKind === 'today' && today.today
          ? {
            label: today.today.label,
            icon: today.today.Icon,
            onPress: startTodayShared,
            loading: today.busy,
            accessibilityLabel: today.today.accessibilityLabel,
          }
          : primaryKind === 'quiz' ? { label: t('Quiz rapides', 'Quiz rapid'), icon: Zap, onPress: openQuizzes } : undefined}
      />

      <MonBacSetupSheet
        visible={sheet != null}
        missing={sheet === 'auto' ? vm.setup.missing : []}
        onDone={doneSheet}
        onClose={closeSheet}
      />
      <MonBacSheet visible={listOpen} title={t('Matières', 'Matyè')} meta={pctRule} onClose={() => setListOpen(false)}>
        <SubjectRows bare subjects={vm.subjects} mode={valueMode} target20={standing.target20} targetPct={standing.targetPct} t={t} onOpen={(subj) => { setListOpen(false); openSubject(subj); }} />
      </MonBacSheet>
      <FrequentChaptersSheet visible={frequentOpen} exam={exam} onClose={() => setFrequentOpen(false)} onStart={startFrequent} />
      <ReviewSession visible={reviewOpen} onClose={() => setReviewOpen(false)} isCreole={isCreole} />
    </SafeAreaView>
  );
}
