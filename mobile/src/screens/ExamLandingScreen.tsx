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
import { X, History, FileText, Clock, RotateCcw, Download } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import {
  ProgressRing, TextLink, IconButton, metaLine, META_SEP, SECTION_GAP,
} from '../components/bd';
import { Skeleton, SkeletonGroup, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useTodayTask } from '../components/home/useTodayTask';
import { useMyLevel } from '../components/home/myLevel';
import { weekHasPlan } from '../components/ui/WeekStrip';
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
import { tileValue, subjectStatus } from '../components/monbac/monBacView';
import {
  ExamFocalCard, ExamSectionTitle, PrepCarousel, SubjectRingRail, MiniTiles, countdownChip,
  type FocalChip, type PrepCard, type SubjectRingCard, type MiniTile,
} from '../components/monbac/ExamensKit';
import { useSavedQuestions } from '../hooks/useSavedQuestions';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { compositionMeta } from '../utils/bacBlanc';
import { msLabel } from '../components/bacblanc/format';
import { PackHeader, PACK_GUTTER } from '../components/pack/PackKit';
import { artFor } from '../components/illustrations/slots';
import { AvatarButton } from '../components/ui/ScreenHeader';
import { useStudentSubjects } from '../hooks/useStudentSubjects';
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
  // ONE today (R4): the task Accueil's row and bar name, opened by the same start.
  const today = useTodayTask(cal, { is9e: exam.kind === '9e' });
  const tk = today.today?.kind ?? null;
  const diagnosticFirst = tk === 'diagnostic' || tk === 'diagnostic-resume';
  const startTodayShared = () => { tapLight(); void today.start(navigation, { inExamsStack: true }); };
  const todayItem = cal.todayItem;
  // Today's line starts what Accueil's row and bar start (useTodayTask.start:
  // cal.targetFor for a plan day, the weak set on the diagnostic's day).
  const startPlanItem = startTodayShared;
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
  // R4: counts only from the saved plan (its persisted start), never from a
  // plan the screen merely computed; else the row invites to set one up.
  const planMeta = !own || !vm.plan || !cal.planStart || weekPlanned === 0 ? t('Organise tes séances', 'Òganize sesyon ou yo')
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

  // The large header scrolls away; past it a 48pt bar pins (R2).
  const [compact, setCompact] = React.useState(false);
  // The header already says the days left: a countdown-only block would repeat it.
  const headerHasDays = own && standing.daysLeft != null && standing.daysLeft >= 0;
  // ONE level (R4): the selector Accueil reads; a completed diagnostic counts.
  const myLevel = useMyLevel(standing, t, subjectDisplayName);
  const measuredLevel = !!myLevel;

  // ── The focal card (P4-R5): chips, the exam, the level ring ─────────────
  const levelState: 'none' | 'loading' | 'measured' | 'unmeasured' = !own ? 'none' : measuredLevel ? 'measured' : vm.loading.readiness ? 'loading' : 'unmeasured';
  const missingGrade = exam.missing.includes('grade');
  const chips: FocalChip[] = missingGrade ? [] : [
    exam.kind === 'bac' && exam.track ? { key: 'track', label: exam.track } : gradeName && exam.kind !== 'bac' ? { key: 'grade', label: gradeName } : null,
    sessionYear ? { key: 'session', label: t(`Session ${sessionYear}`, `Sesyon ${sessionYear}`) } : null,
    headerHasDays ? countdownChip(standing.daysLeft!) : null,
  ].filter(Boolean) as FocalChip[];
  // The ring and objectif need Mon Bac's standing; a diagnostic-only level has no objectif.
  const withTarget = myLevel?.source === 'estimate' || myLevel?.source === 'readiness';
  const est = myLevel ? myLevel.unit === '/20' : standing.mode === 'estimate';
  const objectif = est ? (standing.target20 ?? Math.round(standing.targetPct / 5)) : standing.targetPct;
  const ring = levelState === 'measured' && myLevel
    ? { value: est ? myLevel.value * 5 : myLevel.value, target: withTarget ? (est ? objectif * 5 : objectif) : null, big: String(myLevel.value), unit: est ? '/20' : '%' }
    : levelState === 'unmeasured' ? { value: null, empty: true } : null;
  const levelDetail = levelState === 'measured' && myLevel
    ? [withTarget ? t(`Objectif ${objectif}`, `Objektif ${objectif}`) : '', myLevel.without ?? ''].filter(Boolean).join(META_SEP) : '';
  const focalTitle = missingGrade ? t('Choisis ta classe', 'Chwazi klas ou') : goalName;
  const focalSpoken = [focalTitle, metaLine(...chips.map((c) => c.key === 'days' ? t(`${standing.daysLeft} jours avant ${examWord}`, `${standing.daysLeft} jou anvan ${examWord}`) : c.label)),
    levelState === 'measured' && myLevel ? [myLevel.spoken, withTarget ? t(`objectif ${objectif}`, `objektif ${objectif}`) : ''].filter(Boolean).join(', ')
      : levelState === 'unmeasured' ? t('Mon niveau : pas encore mesuré', 'Nivo mwen : poko mezire') : ''].filter(Boolean).join(', ') || examName;

  // ── Prépare-toi carousel cards (every door of the old rows, real numbers) ──
  const packCount = Number(/^(\d+)/.exec(packs.subtitle ?? '')?.[1] ?? 0);
  const waitingCount = Number(/^(\d+)/.exec(packs.waiting ?? '')?.[1] ?? 0);
  const prepCards: PrepCard[] = [
    quizRow ? { key: 'quiz', testID: 'exam-row-quiz', art: artFor('examens.quizRapides'), title: t('Quiz rapides', 'Quiz rapid'), meta: t('Par notion', 'Pa nosyon'), onPress: openQuizzes } : null,
    !scopeEmpty ? { key: 'annales', testID: 'exam-row-annales', art: artFor('examens.annales'), title: t('Annales', 'Ansyen egzamen'),
      meta: vm.annales.total > 0 ? t(`${vm.annales.total} sujets`, `${vm.annales.total} sijè`) : t('Années passées', 'Ane pase yo'), icon: vm.annales.total > 0 ? FileText : undefined,
      accessibilityLabel: [t('Annales officielles', 'Ansyen egzamen ofisyèl'), annalesMeta].filter(Boolean).join(', '), onPress: openAll } : null,
    blancRow ? { key: 'blanc', testID: 'exam-row-blanc', art: artFor('examens.bacBlanc'), title: blancRow.title,
      live: blancRow.live ? t('En cours', 'Ap fèt') : null,
      meta: blancRow.live ? blancRow.meta : bacBlancOn
        ? (bb.composition ? t(`${bb.composition.papers.length} épreuves`, `${bb.composition.papers.length} eprev`) : t('Chronométré', 'Ak revèy'))
        : durationLabel(vm.mock?.minutes) || (vm.mock ? subjectDisplayName(vm.mock.subject) : ''),
      icon: !blancRow.live && !bacBlancOn && vm.mock?.minutes ? Clock : undefined,
      accessibilityLabel: [blancRow.title, blancRow.meta, blancRow.live ? t('En cours', 'Ap fèt') : ''].filter(Boolean).join(', '), onPress: blancRow.onPress } : null,
    { key: 'plan', testID: 'exam-row-plan', art: artFor('examens.plan'), title: t('Plan de révision', 'Plan revizyon'),
      meta: !own || !vm.plan || !cal.planStart || weekPlanned === 0 ? t('À organiser', 'Pou òganize')
        : t(`${weekDone} / ${weekPlanned} séances`, `${weekDone} / ${weekPlanned} sesyon`),
      accessibilityLabel: [t('Plan de révision', 'Plan revizyon'), planMeta].join(', '), onPress: openPlan },
    { key: 'revision', testID: 'exam-row-revision', art: artFor('examens.pointsFaibles'), title: t('Points faibles', 'Pwen fèb'),
      meta: revisionDue > 0 ? t(`${revisionDue} à revoir`, `${revisionDue} pou revize`) : t('Tes erreurs', 'Erè ou yo'), icon: revisionDue > 0 ? RotateCcw : undefined,
      accessibilityLabel: revisionDue > 0 ? t(`Tes points faibles, ${revisionDue} à revoir`, `Pwen fèb ou yo, ${revisionDue} pou revize`) : t('Tes points faibles', 'Pwen fèb ou yo'), onPress: openRevision },
    { key: 'frequent', testID: 'exam-row-frequent', art: artFor('examens.chapitresCles'), title: t('Chapitres clés', 'Chapit kle'),
      meta: t('D’après les sujets', 'Dapre sijè yo'), accessibilityLabel: [t('Chapitres clés', 'Chapit kle'), frequentMeta].join(', '), onPress: () => setFrequentOpen(true) },
    { key: 'offline', testID: 'exam-row-offline', art: artFor('examens.horsLigne'), title: t('Hors ligne', 'San entènèt'),
      meta: waitingCount > 0 ? t(`${waitingCount} en attente`, `${waitingCount} ap tann`)
        : packCount > 0 ? t(`${packCount} paquet${packCount > 1 ? 's' : ''}`, `${packCount} pake`) : t('À télécharger', 'Pou telechaje'),
      icon: waitingCount > 0 ? undefined : packCount > 0 ? Download : undefined,
      accessibilityLabel: [t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. '), onPress: openOffline },
  ].filter(Boolean) as PrepCard[];

  // ── Ta progression: one small card per measured subject ──────────────────
  const subjectCards: SubjectRingCard[] = measuredAll.map(({ s, m }) => ({
    key: s.subject, subject: s.subject, name: subjectDisplayName(s.subject), bar: m!.bar,
    value: String(m!.value).replace(/^(≈\s*)+/, '').trim(), unit: m!.unit.trim(),
    status: subjectStatus(s, standing.target20, standing.targetPct, valueMode, t),
    spoken: m!.spoken, onPress: () => openSubject(s.subject),
  }));

  // ── Après le Bac / Ton examen tiles ─────────────────────────────────────
  const setupTitle = exam.kind === 'bac' ? (exam.track ? t('Changer de série', 'Chanje seri') : t('Choisir ta filière', 'Chwazi filyè ou'))
    : exam.kind === 'concours' ? t('École visée', 'Lekòl ou vize') : t('Ma classe', 'Klas mwen');
  const afterTiles: MiniTile[] = [
    prefacTile ? { key: 'prefac', testID: 'exam-row-prefac', art: artFor('examens.prefac'), title: 'Préfac', meta: t('Université', 'Inivèsite'),
      accessibilityLabel: t('Préfac, entrée à l’université', 'Prefak, antre nan inivèsite'), onPress: openPrefac } : null,
    !prefacTile ? { key: 'setup', testID: 'exam-row-setup', art: exam.kind === 'concours' ? artFor('examens.ecoleVisee') : artFor('examens.filiere'), title: setupTitle,
      meta: metaLine(examName, gradeName), onPress: openSheet } : null,
    { key: 'other', testID: 'exam-row-other', art: artFor('examens.autres'), title: t('Autres examens', 'Lòt egzamen'), meta: t('Toutes les classes', 'Tout klas yo'), onPress: openOther },
  ].filter(Boolean) as MiniTile[];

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
          const c = y > 56; if (c !== compact) setCompact(c);
        }}
      >
        {/* P4-R5: no subtitle line — the focal card's chip carries the countdown. */}
        <PackHeader
          title={t('Examens', 'Egzamen')}
          subtitle={headerHasDays ? null : subtitle}
          style={{ paddingBottom: 4 }}
          right={<IconButton icon={History} color={colors.muted} accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')} onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />}
        />
        <View style={{ paddingHorizontal: PACK_GUTTER }}>
          {/* Examen en cours: ring, paper, Reprendre. */}
          {resume ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, marginTop: 4 }}>
              {resumePct != null ? <ProgressRing value={resumePct} size={40} label={`${resumePct}`} onSurface={false} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{resume.title}</Text>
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

          {/* The one focal card (R3/R5): the student's own exam — série /
              session / countdown chips, "Mon niveau estimé" and the level
              ring with the objectif as its tick (the same level Accueil reads).
              Always drawn, so nothing pops in; only its level waits.
              ONE tap target (R4): the card opens the readiness page. */}
          <View style={{ marginTop: resume ? 4 : 12 }}>
            <ExamFocalCard
              title={focalTitle}
              chips={chips}
              levelLabel={levelState === 'measured' && myLevel ? myLevel.label : levelState === 'unmeasured' ? t('Niveau pas encore mesuré', 'Nivo poko mezire') : null}
              levelDetail={levelDetail}
              ring={missingGrade ? null : ring}
              art={exam.kind === 'concours' ? artFor('examens.prefac') : artFor('examens.bac')}
              loading={levelState === 'loading'}
              onPress={!own || exam.missing.includes('grade') ? openSheet : openProgress}
              accessibilityLabel={focalSpoken}
            />
          </View>

          {/* This week of the plan: tap a day, read its card. */}
          {/* R4: hidden until the week holds at least one planned day (no strip of empty rings). */}
          {own && vm.plan && weekHasPlan(vm.plan.week) ? (
            <WeekPlan plan={vm.plan} ht={isCreole} t={t} onToday={startPlanItem} onPlan={openPlan} is9e={exam.kind === '9e'}
              todayTask={today.task}
              todayFirst={diagnosticFirst && today.today ? { label: today.today.title, meta: today.today.meta, Icon: today.today.Icon } : null}
              todayDone={todayIsDone} busy={today.busy}
              mockPaper={vm.mock ? { subject: vm.mock.subject, minutes: vm.mock.minutes } : null}
              bacBlanc={bacBlancLine} onBacBlanc={bacBlancOn ? openBacBlanc : undefined} planLink={false} />
          ) : null}

          {/* Prépare-toi (P4-R5): every door as a small card in one carousel. */}
          <ExamSectionTitle title={t('Prépare-toi', 'Prepare ou')} />
          <PrepCarousel cards={prepCards} gutter={PACK_GUTTER} />

          {/* Ta progression: one card per measured subject (ring + status), tap = its readiness page. */}
          {vm.loading.catalog ? (
            <>
              <ExamSectionTitle title={t('Ta progression', 'Pwogrè ou')} />
              <SkeletonGroup>
                <Skeleton width="100%" height={112} radius={CORNER} />
              </SkeletonGroup>
            </>
          ) : vm.catalogFailed && vm.subjects.length === 0 ? (
            <View style={{ marginTop: SECTION_GAP }}>
              <InlineError
                message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
                onRetry={vm.retryCatalog}
              />
            </View>
          ) : subjectCards.length === 0 ? (
            // Nothing measured yet: no section (the focal card says it and
            // leads to the level test). Never a card of empty rings.
            null
          ) : (
            <>
              <ExamSectionTitle title={t('Ta progression', 'Pwogrè ou')}
                action={vm.subjects.length > subjectCards.length ? t('Tout voir', 'Wè tout') : undefined}
                actionLabel={t(`Toutes les matières, ${vm.subjects.length}`, `Tout matyè yo, ${vm.subjects.length}`)}
                onAction={() => setListOpen(true)} />
              <SubjectRingRail cards={subjectCards} gutter={PACK_GUTTER} />
            </>
          )}

          {/* Après le Bac: Préfac + every other exam as two small tiles; the
              filière (setup sheet) is the section's link. Other exams: the
              class / école visée + every other exam. */}
          <ExamSectionTitle title={prefacTile ? t('Après le Bac', 'Apre Bak la') : t('Ton examen', 'Egzamen ou')}
            action={prefacTile ? setupTitle : undefined}
            actionLabel={exam.track ? t(`Série ${exam.track}, changer`, `Seri ${exam.track}, chanje`) : setupTitle}
            onAction={prefacTile ? openSheet : undefined} />
          <MiniTiles tiles={afterTiles} />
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
