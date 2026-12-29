/**
 * Examens tab root (Ted's design pack 04-examens, 2026-12-28) on Mon Bac's
 * data: the student's own exam, from the class (utils/monBac resolveMyExam):
 * Bac {série} / 9ᵉ AF / Concours {école}. Order:
 *   header "Examens" + the countdown line + Mes résultats + avatar (Profil);
 *   it scrolls away and a 48pt bar (title, Mes résultats, avatar) pins on
 *   scroll (R2: ≤ 64pt, iOS large-title behaviour)
 *   resume row / Tes objectifs (own exam, tap = setup sheet; Préfac or
 *   Autres examens) / Ton objectif bac (≈ n/20 "hors français", ≈ n %, or
 *   the countdown; tap = Ma progression) / Cette semaine (week strip)  /
 *   Prépare-toi (Annales, Bac blanc or Examen blanc, Plan de révision,
 *   Mes points faibles = Révision + badge, Chapitres clés, Hors ligne)  /
 *   Ta progression (a bar per subject, tap = its readiness page, Tout
 *   voir = the Matières sheet) / Préfac (filière = setup sheet) + Autres
 *   examens.
 * Below the first national exam (7ᵉ–8ᵉ, NS I–III, no class yet) there is no
 * objective block, no week and no Examen blanc; Quiz rapides is a row. No
 * floating bar (design pack): today's line in Cette semaine is the start.
 * Annales by year live in the paper list's own year filter.
 */
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../navigation/tabBarSpace';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useScrollToTop, useFocusEffect, useRoute, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { X, History } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import {
  ProgressRing, TextLink, Press, IconButton, metaLine, META_SEP, SECTION_GAP, Meter, quietGrey,
} from '../components/bd';
import { Skeleton, SkeletonGroup, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useToday } from '../hooks/useToday';
import { useMonBac } from '../hooks/useMonBac';
import { DAILY_PRACTICE_ENABLED } from '../utils/dailyPractice';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeLevel, normalizeYear, normalizeExamTitle, subjectDisplayName } from '../utils/examUtils';
import { dueReviewCount as countDueReviews } from '../utils/review';
import { displayLevel } from '../utils/courseName';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import type { LastActivity } from '../contexts/store';
import { isOtherAccountDraft } from '../../../shared/examDraft';
import WeekPlan from '../components/monbac/WeekPlan';
import { durationLabel } from '../components/monbac/MockRow';
import SubjectRows from '../components/monbac/SubjectRows';
import MonBacSheet from '../components/monbac/MonBacSheet';
import FrequentChaptersSheet from '../components/monbac/FrequentChaptersSheet';
import MonBacSetupSheet from '../components/monbac/MonBacSetupSheet';
import { tileValue, progressValueText } from '../components/monbac/monBacView';
import { useSavedQuestions } from '../hooks/useSavedQuestions';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { compositionMeta } from '../utils/bacBlanc';
import { msLabel } from '../components/bacblanc/format';
import { PackHeader, PackSectionTitle, PackRow, PackCard, PackBar, PACK_GUTTER } from '../components/pack/PackKit';
import { artFor } from '../components/illustrations/slots';
import { AvatarButton } from '../components/ui/ScreenHeader';
import StatusTag from '../components/ui/StatusTag';
import { useStudentSubjects } from '../hooks/useStudentSubjects';
import { IllustrationTile, type IllustrationName } from '../components/illustrations';
import { ChevronRight } from 'lucide-react-native';
import Icon from '../components/ui/Icon';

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
  const { colors } = useTheme();
  const centerColumn = useContentContainerStyle('readable');
  const insets = useSafeAreaInsets();
  // Tapping the active tab scrolls this screen back to the top.
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const { language, lastActivity } = useStore();
  const grade = useStore((s) => s.grade);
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
  const startTodayShared = () => { tapLight(); void today.start(navigation, { inExamsStack: true }); };
  const todayItem = cal.todayItem;
  // Today's plan line starts what Mon plan's Commencer starts (cal.targetFor
  // today's item), the same item and title Accueil shows; before the first
  // measure it is the shared first step (useToday).
  const [planBusy, setPlanBusy] = React.useState(false);
  const startPlanItem = async () => {
    if (diagnosticFirst || !todayItem) { startTodayShared(); return; }
    if (planBusy) return;
    tapLight();
    setPlanBusy(true);
    try {
      const target = await cal.targetFor(todayItem, t('Entraînement du jour', 'Antrènman jodi a'));
      if (target) (navigation as any).navigate(target.screen, target.params);
    } finally {
      setPlanBusy(false);
    }
  };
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
  const openAll = () => { tapLight(); navigation.navigate('ExamBrowser', { level: exam.level, explicit: true, ...scopeParam }); };
  const openOther = () => { tapLight(); navigation.navigate('OtherExams'); };
  const openMock = () => {
    if (!vm.mock) return;
    tapLight();
    navigation.navigate('ExamOverview', { level: exam.level, examId: vm.mock.examId });
  };
  const packs = usePackSummary('exam');
  const openOffline = () => { tapLight(); navigation.navigate('OfflinePacks', { kind: 'exam', level: exam.catalogLevel }); };

  // No floating bar (design pack): the start is inline. Own exam with a
  // plan: today's line in Cette semaine. Otherwise Quiz rapides is a row.
  const hasDaily = DAILY_PRACTICE_ENABLED && own;
  const quizRow = !own || !vm.plan || !hasDaily;

  const valueMode: 'estimate' | 'readiness' | 'none' = !own ? 'none' : standing.mode === 'estimate' ? 'estimate' : 'readiness';
  const scopeEmpty = !vm.loading.catalog && !vm.catalogFailed && vm.subjects.length === 0 && vm.annales.total === 0;

  // ── Prépare-toi rows: Bac blanc / Examen blanc, Révision, Chapitres clés, Hors ligne ──
  const review = useStore((s) => s.review);
  const dueCount = React.useMemo(() => countDueReviews(review), [review]);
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
  const revisionDue = dueCount + savedCount;
  const openRevision = () => { tapLight(); navigation.navigate('Revision', { backLabel: t('Examens', 'Egzamen') }); };

  // The plan's Bac blanc day: "11 épreuves / 7 jours" before a session,
  // "4 / 11" + En cours during one.
  const bacBlancLine = !bacBlancOn ? null
    : bb.view.mode === 'open' && bb.view.hero.kind === 'count'
      ? { meta: `${bb.view.hero.done} / ${bb.view.hero.total}`, live: true }
      : bb.view.mode === 'open'
        ? { meta: `${bb.view.papers.filter((p) => p.state !== 'todo' && p.state !== 'running' && p.state !== 'noPaper').length} / ${bb.view.papers.filter((p) => p.state !== 'noPaper').length}`, live: true }
        : bb.composition ? { meta: compositionMeta(bb.composition.papers.length, t, META_SEP) } : null;

  // ── Real details for the pack's rows and tiles ─────────────────────────────
  const gradeName = classLabel(grade, t);
  const sessionYear = standing.daysLeft != null ? new Date(Date.now() + standing.daysLeft * 86400000).getFullYear() : null;
  const examName = t(exam.title.fr, exam.title.ht);
  // The Bac goal's tile says "Baccalauréat" (as Accueil does); the série rides in the meta.
  const goalName = exam.kind === 'bac' ? t('Baccalauréat', 'Bakaloreya') : examName;
  const examWord = exam.kind === '9e' ? t('le 9ᵉ AF', '9yèm AF la') : exam.kind === 'concours' ? t('le concours', 'konkou a') : t('le Bac', 'Bak la');
  const subtitle = own && standing.daysLeft != null && standing.daysLeft >= 0
    ? t(`${standing.daysLeft} jours avant ${examWord}`, `${standing.daysLeft} jou anvan ${examWord}`)
    : t('Ton avenir se prépare aujourd’hui.', 'Avni ou ap prepare jodi a.');
  const years = vm.annales.years.map((y) => y.year).filter((y) => /^\d{4}$/.test(y));
  const annalesMeta = vm.annales.total > 0
    ? metaLine(t(`${vm.annales.total} sujets`, `${vm.annales.total} sijè`), years.length > 1 ? `${years[years.length - 1]}–${years[0]}` : years[0] ?? '')
    : '';
  const mockMeta = vm.mock ? metaLine(subjectDisplayName(vm.mock.subject), vm.mock.year ? String(vm.mock.year) : '', durationLabel(vm.mock.minutes)) : '';
  const blancRow = bacBlancOn
    ? { title: t('Bac blanc', 'Bak blan'), meta: bacBlancLine?.meta ?? t('Entraînement chronométré', 'Antrènman ak revèy'), live: !!bacBlancLine?.live, onPress: openBacBlanc }
    : own && vm.mock ? { title: t('Examen blanc', 'Egzamen blan'), meta: mockMeta, live: false, onPress: openMock } : null;
  // R3: the week row above already says today's questions and minutes; the
  // plan row says how the week is going (sessions done / planned).
  const weekDone = vm.plan ? vm.plan.week.filter((d) => d.state === 'done' || d.state === 'todayDone').length : 0;
  const weekPlanned = vm.plan ? vm.plan.week.filter((d) => d.state !== 'rest').length : 0;
  const planMeta = !own || !vm.plan || weekPlanned === 0 ? t('Organise tes séances', 'Òganize sesyon ou yo')
    : weekDone === 0 ? t(`${weekPlanned} séance${weekPlanned > 1 ? "s" : ""} prévue${weekPlanned > 1 ? "s" : ""} cette semaine`, `${weekPlanned} sesyon prevwa semèn sa a`)
      : t(`${weekDone} séance${weekDone > 1 ? 's' : ''} sur ${weekPlanned} cette semaine`, `${weekDone} sesyon sou ${weekPlanned} semèn sa a`);
  // R3: the list weighs each chapter's share of the real papers' questions with
  // the coefficient and the student's need (useAskedChapters), so the meta says
  // where it comes from rather than claiming a pure frequency ranking.
  const frequentMeta = exam.kind === '9e' ? t('D’après les sujets du 9ᵉ AF', 'Dapre sijè 9yèm AF yo')
    : exam.kind === 'concours' ? t('D’après les sujets du concours', 'Dapre sijè konkou yo')
      : t('D’après les sujets du Bac', 'Dapre sijè Bak yo');
  // Second objective: Préfac after the Bac; everyone else, every other exam.
  const prefacTile = exam.kind === 'bac';
  const openPrefac = () => { tapLight(); navigation.navigate('ExamBrowser', { level: 'university', explicit: true }); };

  // Ta progression: the scope's subjects in R18 order, measured first.
  // Which order: the one student-subject list (Cours, Accueil); a scope
  // subject the list does not have keeps its place after them.
  const { subjects: mine } = useStudentSubjects();
  const orderOf = React.useMemo(() => new Map(mine.map((x, i) => [normalizeSubject(x.subject) || x.subject, i])), [mine]);
  const ordered = React.useMemo(() => {
    const rank = (subj: string) => orderOf.get(normalizeSubject(subj) || subj) ?? Number.MAX_SAFE_INTEGER;
    return vm.subjects.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x.subject) - rank(b.x.subject) || a.i - b.i).map(({ x }) => x);
  }, [vm.subjects, orderOf]);
  // R3: measured subjects only (an unmeasured subject is never an empty bar).
  const measuredAll = ordered.map((s) => ({ s, m: tileValue(s, valueMode, t) })).filter((x) => x.m != null);
  const progressRows = measuredAll.slice(0, PROGRESS_ROWS);

  // The large header scrolls away; past it a 48pt bar pins (R2).
  const [compact, setCompact] = React.useState(false);
  // The header already says the days left: a countdown-only block would repeat it.
  const headerHasDays = own && standing.daysLeft != null && standing.daysLeft >= 0;
  const measuredLevel = standing.mode === 'estimate' || standing.mode === 'readiness';

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {/* Pinned compact bar (48pt): only once the large title has scrolled away. */}
      {compact ? (
        <View testID="exam-compact-header" style={[centerColumn, {
          position: 'absolute', top: insets.top, left: 0, right: 0, zIndex: 2, height: 48,
          paddingHorizontal: PACK_GUTTER, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.bg,
        }]}>
          <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.ink }}>
            {t('Examens', 'Egzamen')}
            {headerHasDays ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{`   ${standing.daysLeft} j`}</Text> : null}
          </Text>
          <IconButton icon={History} color={colors.muted} accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')} onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />
          <AvatarButton size={30} />
        </View>
      ) : null}

      <ScrollView
        alwaysBounceVertical={false}
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={[{ paddingBottom: tabBarSpace(insets.bottom) + 24 }, centerColumn]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const c = y > 64; if (c !== compact) setCompact(c);
        }}
      >
        <PackHeader
          title={t('Examens', 'Egzamen')}
          subtitle={subtitle}
          style={{ paddingBottom: 8 }}
          right={<IconButton icon={History} color={colors.muted} accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')} onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />}
        />
        <View style={{ paddingHorizontal: PACK_GUTTER }}>
          {/* Examen en cours: ring, paper, Reprendre. */}
          {resume ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, marginTop: 8 }}>
              {resumePct != null ? <ProgressRing value={resumePct} size={40} label={`${resumePct}`} onSurface={false} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink }}>{resume.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{metaLine(resume.context, resumeMeta)}</Text>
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
                <Icon as={X} color={colors.muted} size="md" />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* The one focal card (R3): the student's own exam with its real
              readiness line (Mon niveau estimé, the same standing Accueil reads).
              Always drawn, so nothing pops in; only its level line waits. */}
          <PackSectionTitle title={own ? objectiveTitle(exam.kind, t) : t('Ton examen', 'Egzamen ou')} first={!resume} />
          <GoalCard
            art={exam.kind === 'concours' ? artFor('examens.prefac') : artFor('examens.bac')}
            title={exam.missing.includes('grade') ? t('Choisis ta classe', 'Chwazi klas ou') : goalName}
            meta={metaLine(exam.kind === 'bac' && exam.track ? exam.track : '', sessionYear ? t(`Session ${sessionYear}`, `Sesyon ${sessionYear}`) : '', gradeName)}
            standing={standing}
            level={!own ? 'none' : vm.loading.readiness ? 'loading' : measuredLevel ? 'measured' : 'unmeasured'}
            t={t}
            onPress={!own || exam.missing.includes('grade') ? openSheet
              : !vm.loading.readiness && !measuredLevel && diagnosticFirst ? startTodayShared : openProgress}
            examName={examName}
          />

          {/* This week of the plan: tap a day, read its one line. */}
          {own && vm.plan ? (
            <WeekPlan plan={vm.plan} ht={isCreole} t={t} onToday={startPlanItem} onPlan={openPlan} is9e={exam.kind === '9e'}
              todayFirst={diagnosticFirst && today.today ? { label: today.today.title, meta: today.today.meta, Icon: today.today.Icon } : null}
              todayDone={todayIsDone} busy={planBusy || today.busy}
              mockPaper={vm.mock ? { subject: vm.mock.subject, minutes: vm.mock.minutes } : null}
              bacBlanc={bacBlancLine} onBacBlanc={bacBlancOn ? openBacBlanc : undefined} planLink={false} />
          ) : null}

          {/* Prépare-toi: every door of the old shortcuts, as illustrated rows. */}
          <PackSectionTitle title={t('Prépare-toi', 'Prepare ou')} />
          {quizRow ? (
            <PackRow art={artFor('examens.quizRapides')} title={t('Quiz rapides', 'Quiz rapid')} subtitle={t('Une notion, quelques questions', 'Yon nosyon, kèk kesyon')} onPress={openQuizzes} testID="exam-row-quiz" />
          ) : null}
          {!scopeEmpty ? (
            <PackRow art={artFor('examens.annales')} title={t('Annales officielles', 'Ansyen egzamen ofisyèl')}
              subtitle={annalesMeta || t('Sujets des années précédentes', 'Sijè ane pase yo')} onPress={openAll} testID="exam-row-annales" />
          ) : null}
          {blancRow ? (
            <PackRow art={artFor('examens.bacBlanc')} title={blancRow.title} testID="exam-row-blanc"
              subtitle={blancRow.live ? (
                <StatusTag state="mastered" label={t('En cours', 'Ap fèt')} detail={blancRow.meta} style={{ marginTop: 1 }} />
              ) : blancRow.meta}
              onPress={blancRow.onPress}
              accessibilityLabel={[blancRow.title, blancRow.meta, blancRow.live ? t('En cours', 'Ap fèt') : ''].filter(Boolean).join(', ')} />
          ) : null}
          <PackRow art={artFor('examens.plan')} title={t('Plan de révision', 'Plan revizyon')} subtitle={planMeta} onPress={openPlan} testID="exam-row-plan" />
          <PackRow art={artFor('examens.pointsFaibles')} title={t('Tes points faibles', 'Pwen fèb ou yo')} testID="exam-row-revision"
            subtitle={metaLine(t('Tes erreurs', 'Erè ou yo'), t('À revoir', 'Pou revize'))} badge={revisionDue} onPress={openRevision}
            accessibilityLabel={revisionDue > 0 ? t(`Tes points faibles, ${revisionDue} à revoir`, `Pwen fèb ou yo, ${revisionDue} pou revize`) : t('Tes points faibles', 'Pwen fèb ou yo')} />
          <PackRow art={artFor('examens.chapitresCles')} title={t('Chapitres clés', 'Chapit kle')} subtitle={frequentMeta} onPress={() => setFrequentOpen(true)} testID="exam-row-frequent" />
          <PackRow art={artFor('examens.horsLigne')} title={t('Hors ligne', 'San entènèt')} subtitle={packs.subtitle || t('Sujets téléchargés', 'Sijè telechaje')} onPress={openOffline} last testID="exam-row-offline"
            accessibilityLabel={[t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. ')} />

          {/* Ta progression: one bar per subject (real mastery), tap = its readiness page. */}
          {vm.loading.catalog ? (
            <>
              <PackSectionTitle title={t('Ta progression', 'Pwogrè ou')} />
              <SkeletonGroup>
                <Skeleton width="100%" height={180} radius={CORNER} />
              </SkeletonGroup>
            </>
          ) : vm.catalogFailed && vm.subjects.length === 0 ? (
            <View style={{ marginTop: SECTION_GAP }}>
              <InlineError
                message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
                onRetry={vm.retryCatalog}
              />
            </View>
          ) : progressRows.length === 0 ? (
            // Nothing measured yet: no section (the focal card says it and
            // leads to the level test). Never a card of empty bars.
            null
          ) : (
            <>
              <PackSectionTitle title={t('Ta progression', 'Pwogrè ou')}
                action={vm.subjects.length > PROGRESS_ROWS ? t('Tout voir', 'Wè tout') : undefined}
                actionLabel={t(`Toutes les matières, ${vm.subjects.length}`, `Tout matyè yo, ${vm.subjects.length}`)}
                onAction={() => setListOpen(true)} />
              <PackCard style={{ paddingVertical: 4 }}>
                {progressRows.map(({ s, m }) => (
                  <Press key={s.subject} onPress={() => openSubject(s.subject)} accessibilityRole="button"
                    accessibilityLabel={[subjectDisplayName(s.subject), m!.spoken].join(', ')}
                    style={({ pressed }) => ({ paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{subjectDisplayName(s.subject)}</Text>
                      <Text testID="exam-progress-value" style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{progressValueText(m!)}</Text>
                    </View>
                    <PackBar value={m!.bar} style={{ marginTop: 8 }} />
                  </Press>
                ))}
              </PackCard>
            </>
          )}

          {/* Préfac (after the Bac) + the setup sheet (filière, class or école
              visée) + every other exam. R3: Préfac is a row, not a second cover. */}
          <PackSectionTitle title={prefacTile ? t('Après le Bac', 'Apre Bak la') : t('Ton examen', 'Egzamen ou')} />
          {prefacTile ? (
            <PackRow art={artFor('examens.prefac')} title="Préfac" subtitle={t('Entrée à l’université', 'Antre nan inivèsite')} onPress={openPrefac} testID="exam-row-prefac" />
          ) : null}
          <PackRow art={exam.kind === 'concours' ? artFor('examens.ecoleVisee') : artFor('examens.filiere')} title={exam.kind === 'bac' ? t('Choisir ta filière', 'Chwazi filyè ou') : exam.kind === 'concours' ? t('Choisir ton école visée', 'Chwazi lekòl ou vize') : t('Changer de classe', 'Chanje klas')}
            subtitle={exam.kind === 'bac' ? (exam.track ? t(`Série ${exam.track}`, `Seri ${exam.track}`) : t('Pas encore choisie', 'Poko chwazi'))
              : metaLine(examName, gradeName)}
            onPress={openSheet} testID="exam-row-setup" />
          <PackRow art={artFor('examens.autres')} title={t('Autres examens', 'Lòt egzamen')} subtitle={t('Toutes les classes', 'Tout klas yo')} onPress={openOther} last testID="exam-row-other" />
        </View>
      </ScrollView>

      <MonBacSetupSheet
        visible={sheet != null}
        missing={sheet === 'auto' ? vm.setup.missing : []}
        onDone={doneSheet}
        onClose={closeSheet}
      />
      <MonBacSheet visible={listOpen} title={t('Matières', 'Matyè')} onClose={() => setListOpen(false)}>
        <SubjectRows bare subjects={vm.subjects} mode={valueMode} target20={standing.target20} targetPct={standing.targetPct} t={t} onOpen={(subj) => { setListOpen(false); openSubject(subj); }} />
      </MonBacSheet>
      <FrequentChaptersSheet visible={frequentOpen} exam={exam} onClose={() => setFrequentOpen(false)} onStart={startFrequent} />
    </SafeAreaView>
  );
}

/** Rows shown under "Ta progression" before "Tout voir". */
const PROGRESS_ROWS = 5;

function objectiveTitle(kind: 'bac' | '9e' | 'concours', t: (fr: string, ht: string) => string): string {
  return kind === '9e' ? t('Ton objectif 9ᵉ AF', 'Objektif 9yèm AF ou') : kind === 'concours' ? t('Ton objectif concours', 'Objektif konkou ou') : t('Ton objectif bac', 'Objektif bak ou');
}

/** The class, as the setup sheet names it ("NS IV", "9ᵉ AF", "Après le Bac"). */
export function classLabel(grade: string | null | undefined, t: (fr: string, ht: string) => string): string {
  const g = String(grade ?? '').trim();
  if (!g) return '';
  if (/^ns/i.test(g)) return displayLevel(g);
  if (/^9/.test(g)) return t('9ᵉ AF', '9yèm AF');
  if (/^[78]/.test(g)) return t(`${g[0]}ᵉ`, `${g[0]}yèm`);
  if (/post|bac/i.test(g)) return t('Après le Bac', 'Apre Bak');
  return g;
}

/**
 * The Examens focal card (R3): the exam (art 64, title, série / session /
 * class) and, under it, its real readiness line: "Mon niveau estimé" with
 * ≈ n/20 or ≈ n %, the objectif and the meter (the same standing Accueil
 * shows). Not measured yet: "Pas encore mesuré" and the way to measure it,
 * no empty meter. While the level loads, its slot is reserved (no pop).
 */
function GoalCard({ art, title, meta, standing, level, t, onPress, examName }: {
  art: IllustrationName; title: string; meta: string;
  standing: { mode: string; estimate20?: number; pct?: number; target20: number | null; targetPct: number; excluded: string[] };
  level: 'none' | 'loading' | 'measured' | 'unmeasured';
  t: (fr: string, ht: string) => string; onPress: () => void; examName: string;
}) {
  const { colors, isDark } = useTheme();
  const est = standing.mode === 'estimate';
  const meterValue = est && standing.estimate20 != null ? standing.estimate20 * 5 : standing.pct ?? null;
  const meterTarget = est && standing.target20 != null ? standing.target20 * 5 : standing.targetPct;
  const objectif = est ? (standing.target20 ?? Math.round(standing.targetPct / 5)) : standing.targetPct;
  const without = est && standing.excluded.length > 0
    ? t(`hors ${standing.excluded.map((x) => subjectDisplayName(x).toLowerCase()).join(', ')}`, `san ${standing.excluded.map((x) => subjectDisplayName(x).toLowerCase()).join(', ')}`)
    : '';
  const label = t('Mon niveau estimé', 'Nivo mwen estime');
  const spoken = level === 'measured'
    ? [label, est ? t(`environ ${standing.estimate20} sur 20`, `anviwon ${standing.estimate20} sou 20`) : t(`environ ${standing.pct} %`, `anviwon ${standing.pct} %`), t(`objectif ${objectif}`, `objektif ${objectif}`), without].filter(Boolean).join(', ')
    : level === 'unmeasured' ? t('Mon niveau : pas encore mesuré', 'Nivo mwen : poko mezire') : '';
  // R4 (Ted: the top cards are too big): ≤ 112pt. Art 48; the title, the
  // série / session line, and the level merged into the text column as its
  // last line ("Mon niveau estimé ≈ 11 /20"); the meter and the objectif
  // share one thin line under it. Nothing dropped, no separate block.
  const levelLine = level === 'loading' ? (
    <Skeleton width="70%" height={14} radius={CORNER} style={{ marginTop: 5 }} />
  ) : level === 'measured' ? (
    <Text testID="exam-goal-level" numberOfLines={1} style={{ marginTop: 2, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>
      {`${label} `}
      <Text style={{ fontFamily: fonts.heading, color: colors.ink }}>{est ? `≈ ${standing.estimate20 ?? ''}` : `≈ ${standing.pct ?? ''} %`}</Text>
      {est ? <Text style={{ fontFamily: fonts.regular, color: colors.muted }}>{' /20'}</Text> : null}
    </Text>
  ) : level === 'unmeasured' ? (
    <Text testID="exam-goal-unmeasured" numberOfLines={1} style={{ marginTop: 2, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.azure }}>
      {t('Mesurer mon niveau', 'Mezire nivo mwen')}
    </Text>
  ) : null;
  return (
    <PackCard onPress={onPress} testID="exam-goal-card" style={{ paddingVertical: 14, paddingHorizontal: 14 }} accessibilityLabel={[title, meta, spoken].filter(Boolean).join(', ') || examName}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IllustrationTile name={art} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
          {meta ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
            {meta}
          </Text> : null}
          {levelLine}
        </View>
        <Icon as={ChevronRight} color={quietGrey(isDark)} size="md" />
      </View>
      {level === 'measured' && meterValue != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <Meter value={meterValue} target={meterTarget} height={4} style={{ flex: 1 }} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {[t(`Objectif ${objectif}${est ? ' /20' : ' %'}`, `Objektif ${objectif}${est ? ' /20' : ' %'}`), without].filter(Boolean).join(META_SEP)}
          </Text>
        </View>
      ) : null}
    </PackCard>
  );
}

