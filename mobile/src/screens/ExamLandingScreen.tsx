import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useScrollToTop, useFocusEffect, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { X, History, Zap, Plus, Calendar, CloudDownload, ChevronRight, ChevronDown, Target, FileText } from 'lucide-react-native';
import useStore from '../contexts/store';
import { gradeProfile, examLandingLevel, TRACKS as ALL_TRACKS, TRACK_LEVEL } from '../config/trackConfig';
import { useTheme, fonts } from '../theme/theme';
import PressableScale from '../components/ui/PressableScale';
import {
  Tabs, PageTitle, StatNumber, Label, Meter, ProgressRing, SectionTitle, ValueRow,
  ActionBar, actionBarSpace, TextLink, Press, MiniBar, IconButton, metaLine, META_SEP,
} from '../components/bd';
import { Skeleton, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { useExamPreparation } from '../hooks/useExamPreparation';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useToday } from '../hooks/useToday';
import { DAILY_PRACTICE_ENABLED, DAILY_COUNT, DAILY_MINUTES, todayDailySize } from '../utils/dailyPractice';
import { readinessExamForGrade, daysUntilExam } from '../utils/examReadiness';
import { useReadinessTarget } from '../hooks/useProfileDetails';
import { paperInTrack, trackPaperCounts } from '../utils/examTracks';
import { schoolOptions, paperInSchool, schoolStorageKey, ALL_SCHOOLS } from '../utils/examSchools';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { subjectIcon } from '../utils/subjectIcon';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeLevel, normalizeYear, normalizeExamTitle, subjectDisplayName, isListedExam } from '../utils/examUtils';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import type { LastActivity } from '../contexts/store';
import { isOtherAccountDraft } from '../../../shared/examDraft';
import { CORNER } from '../theme/theme';
import { useSkills } from '../services/skillStore';
import { workCountBySubject, verifyCountBySubject, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { compareSubjects, trackCoefficients } from '../components/courses/subjectOrder';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamLanding'>;

// The Bac séries, straight from the canonical cross-platform config. This
// screen used to declare its own list with codes 'LETT' and 'TEC', which exist
// nowhere else: setTrack('LETT') then silently broke every consumer
// (TRACK_COEFFICIENTS['LETT'] is undefined → unweighted readiness, StudyPlan's
// TRACKS.find returns undefined, parseTrackDirectives never matches).
// PREFAC is excluded — these chips sit under the Terminale (Bac) card.
const TRACKS = ALL_TRACKS.filter((tr) => TRACK_LEVEL[tr.code] === 'baccalaureat');

// The three exam worlds, as the web's switch: Bac | 9ᵉ AF | Université.
const LEVELS = [
  { id: 'terminale', label: 'Bac', labelHt: 'Bak', long: 'Baccalauréat', longHt: 'Bakaloreya' },
  { id: '9e', label: '9ᵉ AF', labelHt: '9yèm AF', long: '9ᵉ année fondamentale', longHt: '9yèm ane fondamantal' },
  { id: 'university', label: 'Université', labelHt: 'Inivèsite', long: 'Université', longHt: 'Inivèsite' },
] as const;
type LevelId = typeof LEVELS[number]['id'];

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

type SubjectStat = { subject: string; count: number; minYear: number; maxYear: number };
type RecentPaper = { examId: string; subject: string; year: number; session: string; minutes: number; questions: number };

function levelOf(entry: any): LevelId | null {
  const lvl = String(entry?.level ?? entry?.niveau ?? '').toLowerCase();
  const match = Object.entries(LEVEL_FILTER_MAP).find(([, needles]) => needles.some((n) => lvl.includes(n)));
  return (match?.[0] as LevelId) ?? null;
}

function durationLabel(min: number, t: (fr: string, ht: string) => string): string {
  if (!min) return '';
  if (min % 60 === 0) return `${min / 60} h`;
  if (min > 60) return `${Math.floor(min / 60)} h ${min % 60}`;
  return t(`${min} min`, `${min} min`);
}

export default function ExamLandingScreen() {
  // The Objectif marker: the student's Note visée ×5 (Profil), else 80.
  const readinessTarget = useReadinessTarget();
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  // Tapping the active tab scrolls this screen back to the top.
  const scrollRef = React.useRef<any>(null);
  useScrollToTop(scrollRef);
  const { language, track, grade, lastActivity, setTrack, setOnboardingCompleted } = useStore();
  const uid = useStore((s) => s.user?.uid ?? null);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  // The student's own exam level — or, below the first national paper, the
  // next one they will sit (7ᵉ–8ᵉ → 9ᵉ AF, NS1–NS3 → Bac) — is preselected.
  const EXAM_LEVEL_TO_ID: Record<string, LevelId> = { baccalaureat: 'terminale', universite: 'university', '9eme_af': '9e' };
  // examLandingLevel(null) is null: with no grade the switch keeps Bac.
  const myLevelId: LevelId | null = EXAM_LEVEL_TO_ID[examLandingLevel(grade) ?? ''] ?? null;
  // 7ᵉ, 8ᵉ, NS1–NS3: no national paper is theirs yet — quick practice leads.
  const offLevel = !!grade && !gradeProfile(grade).examLevel;
  const gradeShort = ({ '7e': '7ᵉ', '8e': '8ᵉ', NS1: 'NS I', NS2: 'NS II', NS3: 'NS III' } as Record<string, string>)[grade ?? ''] ?? '';
  const [level, setLevel] = React.useState<LevelId>(myLevelId ?? 'terminale');
  const levelTouched = React.useRef(false);
  React.useEffect(() => {
    if (!levelTouched.current && myLevelId) setLevel(myLevelId);
  }, [myLevelId]);

  // ── The catalog: counts and newest papers come from the real index ────────
  const [catalog, setCatalog] = React.useState<any[] | null>(null);
  // A failed fetch is NOT "no subjects": keep it distinct so the tile grid
  // offers a retry instead of telling the student the level is empty.
  const [catalogFailed, setCatalogFailed] = React.useState(false);
  const [catalogAttempt, setCatalogAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setCatalogFailed(false);
    fetchCatalogIndex()
      .then((c) => { if (active) setCatalog(Array.isArray(c) ? c : []); })
      .catch(() => { if (active) { setCatalog([]); setCatalogFailed(true); } });
    return () => { active = false; };
  }, [catalogAttempt]);

  // Filière: defaults to Mon objectif's filière (the store's `track`, synced
  // with users/{uid}.track), and follows it until the student picks one here.
  const savedTrack = track && TRACKS.some((tr) => tr.code === track) ? track : null;
  const [trackView, setTrackView] = React.useState<string>(() => savedTrack ?? 'all');
  const trackTouched = React.useRef(false);
  React.useEffect(() => {
    if (!trackTouched.current && savedTrack) setTrackView(savedTrack);
  }, [savedTrack]);
  // The compact selector ("SMP ▾") opens the options inline, under the tabs.
  const [trackOpen, setTrackOpen] = React.useState(false);
  // Chips only for séries that have papers of their own in the catalog.
  const trackCounts = React.useMemo(
    () => trackPaperCounts((catalog ?? []).filter((e) => isListedExam(e) && levelOf(e) === 'terminale')),
    [catalog],
  );
  const shownTracks = catalog == null ? TRACKS : TRACKS.filter((tr) => (trackCounts[tr.code] ?? 0) > 0);

  // École visée (Université): the web's school filter, remembered per account.
  const schoolChoices = React.useMemo(
    () => schoolOptions((catalog ?? []).filter((e) => isListedExam(e) && levelOf(e) === 'university')),
    [catalog],
  );
  const [schoolView, setSchoolView] = React.useState<string>(ALL_SCHOOLS);
  React.useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(schoolStorageKey(uid)).then((v) => { if (alive && v) setSchoolView(v); }).catch(() => {});
    return () => { alive = false; };
  }, [uid]);
  function pickSchool(key: string) {
    tapLight();
    setSchoolView(key);
    AsyncStorage.setItem(schoolStorageKey(uid), key).catch(() => {});
  }
  // A remembered school that left the catalog falls back to all.
  const activeSchool = schoolView !== ALL_SCHOOLS && catalog && !schoolChoices.options.some((o) => o.key === schoolView) ? ALL_SCHOOLS : schoolView;

  const { subjects, recent, latestYear } = React.useMemo(() => {
    const bySubject = new Map<string, SubjectStat>();
    const newest = new Map<string, RecentPaper>();
    let n = 0;
    for (const e of catalog ?? []) {
      // Hidden papers (duplicates, split bundles) stay reachable by link but
      // are never counted or listed: the browser shows the same total.
      if (!isListedExam(e) || levelOf(e) !== level) continue;
      // Filière (Bac): the série's own papers plus the common ("ALL") ones.
      if (level === 'terminale' && !paperInTrack(e, trackView)) continue;
      if (level === 'university' && !paperInSchool(e, activeSchool, schoolChoices.others)) continue;
      const subject = normalizeSubject(e?.subject ?? '');
      if (!subject || subject === 'Autre') continue;
      n += 1;
      const { year, session } = normalizeYear(e?.year);
      const cur = bySubject.get(subject) ?? { subject, count: 0, minYear: 0, maxYear: 0 };
      cur.count += 1;
      if (year) {
        cur.minYear = cur.minYear ? Math.min(cur.minYear, year) : year;
        cur.maxYear = Math.max(cur.maxYear, year);
      }
      bySubject.set(subject, cur);
      const examId = String(e?.exam_id ?? e?.id ?? '');
      const prev = newest.get(subject);
      if (examId && year && (!prev || year > prev.year)) {
        newest.set(subject, {
          examId, subject, year, session,
          minutes: Number(e?.duration_minutes) || 0,
          questions: Number(e?._questionCount) || 0,
        });
      }
    }
    // R18: the one subject order (Cours Au Bac too): the filière's
    // coefficient, heaviest first, then the name.
    const co = level === 'terminale' && trackView !== 'all' ? trackCoefficients(trackView) : {};
    const list = Array.from(bySubject.values()).sort((a, b) => compareSubjects(a.subject, b.subject, co, subjectDisplayName));
    const papers = Array.from(newest.values()).sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject, 'fr'));
    // The newest session: that year's paper in each subject (the web's
    // "Session 2025"), so the year is the heading, not a badge on every row.
    const latestYear = papers.reduce((m, p) => Math.max(m, p.year), 0);
    const session = papers.filter((p) => p.year === latestYear).slice(0, 8);
    const minYear = list.reduce((m, x) => (x.minYear && (!m || x.minYear < m) ? x.minYear : m), 0);
    return { subjects: list, total: n, recent: session, latestYear, span: minYear && latestYear ? [minYear, latestYear] as const : null };
  }, [catalog, level, trackView, activeSchool, schoolChoices]);

  // Filière: "Toutes" is a view choice only — it never clears the student's
  // saved série (readiness weighting and the study plan read it).
  // A pick here is a view choice when Mon objectif already has a filière (it
  // is changed in Profil); with none saved, the first pick becomes it.
  function pickTrack(code: string) {
    tapLight();
    trackTouched.current = true;
    setTrackView(code);
    setTrackOpen(false);
    if (code === 'all' || savedTrack) return;
    setTrack(code);
    setOnboardingCompleted(true);
  }
  const trackLabel = trackView === 'all'
    ? t('Toutes', 'Tout')
    : (TRACKS.find((tr) => tr.code === trackView)?.shortLabel ?? trackView);

  // Unfinished exam → the "Continuer" card. `null` covers both "still looking"
  // and "nothing to resume", so the card only ever appears once we KNOW there
  // is something (never a placeholder, never a flicker in and out).
  const [resume, setResume] = React.useState<ResumableExam | null>(null);

  // Re-checked on every focus, so submitting or restarting an exam and coming
  // back here updates (or clears) the card. Never clears optimistically before
  // the async read resolves.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      findResumableExam(myLevelId ?? 'terminale', lastActivity, uid)
        .then((r) => { if (active) setResume(r); })
        .catch(() => { /* keep whatever is on screen */ });
      return () => { active = false; };
    }, [myLevelId, lastActivity, uid]),
  );

  function continueExam(target: ResumableExam) {
    tapLight();
    // Plain in-stack push: ExamLanding IS the root of ExamsNavigator, so back
    // pops to this screen. autostart: the student is resuming — no need to
    // re-read the intro page.
    navigation.navigate('ExamTake', { level: target.level, examId: target.examId, autostart: true });
  }

  // "3 réponses · il y a 2 h" — recognisable at a glance.
  const resumeMeta = React.useMemo(() => {
    if (!resume) return '';
    const answered = resume.answered > 0
      ? (resume.total > 0
        ? t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''} sur ${resume.total}`, `${resume.answered} repons sou ${resume.total}`)
        : t(`${resume.answered} réponse${resume.answered > 1 ? 's' : ''}`, `${resume.answered} repons`))
      : '';
    return metaLine(answered, relativeWhen(resume.updatedAt, isCreole));
  }, [resume, isCreole]); // eslint-disable-line react-hooks/exhaustive-deps

  function dismissResume(target: ResumableExam) {
    tapLight();
    AsyncStorage.setItem(
      CONTINUE_DISMISS_KEY,
      JSON.stringify({ examId: target.examId, ts: target.updatedAt }),
    ).catch(() => {});
    setResume(null);
  }

  // The chosen filière travels into the paper list.
  const trackParam = level === 'terminale' && trackView !== 'all'
    ? { track: trackView }
    : level === 'university' && activeSchool !== ALL_SCHOOLS ? { school: activeSchool } : {};
  const openSubject = (subject: string) => {
    tapLight();
    navigation.navigate('ExamBrowser', { level, subject, explicit: true, ...trackParam });
  };
  const openAll = () => {
    tapLight();
    navigation.navigate('ExamBrowser', { level, explicit: true, ...trackParam });
  };
  const openQuizzes = () => { tapLight(); navigation.navigate('Quizzes', undefined); };
  const openBuilder = () => { tapLight(); navigation.navigate('ExamBuilder', { level, ...trackParam }); };
  // StudyPlan is a root modal (AppNavigator): navigate() bubbles up to it.
  const openPlan = () => { tapLight(); (navigation as any).navigate('StudyPlan'); };

  // ── Readiness strip: only for the student actually sitting the paper
  // (utils/examReadiness, shared with Home): NS4 → Bac, 9e AF → 9e (only once
  // a 9e paper has been scored). Computed from their own papers of that level
  // (hooks/useExamPreparation); the per-subject detail lives on Ma préparation.
  const readinessExam = readinessExamForGrade(grade);
  const prep = useExamPreparation(readinessExam);
  const stripLevel: LevelId | null = readinessExam === 'bac' ? 'terminale' : readinessExam === '9e' ? '9e' : null;
  const showStrip = !!readinessExam && level === stripLevel && (readinessExam === 'bac' || prep.overall != null);
  const examName = readinessExam === '9e' ? t('le 9e', '9yèm nan') : t('le Bac', 'Bak la');
  // Days to the first exam day (MENFP 2026-2027 calendar); hidden once it starts.
  const examDays = daysUntilExam(readinessExam);
  // R18: with no score yet, "Bac dans 182 j" joins the level tabs (right
  // side) instead of a lone band; once scored, the strip carries the days.
  const daysInTabs = showStrip && !offLevel && !prep.isLoading && prep.overall == null && examDays != null;
  const daysShort = examDays != null
    ? t(`${readinessExam === '9e' ? '9e AF' : 'Bac'} dans ${examDays} j`, `${readinessExam === '9e' ? '9yèm AF' : 'Bak'} nan ${examDays} j`)
    : '';
  const openPreparation = () => { tapLight(); navigation.navigate('ExamPreparation', undefined); };
  const openDiagnostic = () => {
    tapLight();
    navigation.navigate('Diagnostic', { exam: readinessExam });
  };
  // Readiness per subject (A's examens.png): only on the level the student
  // sits, once at least one subject is scored. Rows come weakest first.
  const showSubjectReadiness = showStrip && prep.overall != null;
  const pctBySubject = React.useMemo(() => {
    const m = new Map<string, number | null>();
    for (const r of prep.rows) m.set(r.subject, r.pct);
    return m;
  }, [prep.rows]);
  // Chapters "à travailler" per subject (skill model), for the scored rows'
  // meta: "2 à travailler" instead of the years (R12).
  const skillMap = useSkills(uid);
  const diagSummary = useDiagnosticSummary();
  const weakBySubject = React.useMemo(() => {
    const m = new Map<string, number>();
    if (!showSubjectReadiness) return m;
    // The one "à travailler" list (workList: diagnostic + skill-model weak
    // chapters), so this count matches Home's hero and list.
    for (const [k, n] of workCountBySubject(diagSummary.summary, skillMap, normalizeSubject)) m.set(k, n);
    return m;
  }, [showSubjectReadiness, skillMap, diagSummary.summary]);
  // R24: the diagnostic's pending "à vérifier" per subject, so a scored row
  // with one says "1 à vérifier" (amber), never "À jour".
  const verifyBySubject = React.useMemo(() => {
    if (!showSubjectReadiness) return new Map<string, number>();
    return verifyCountBySubject(diagSummary.summary, skillMap, normalizeSubject);
  }, [showSubjectReadiness, skillMap, diagSummary.summary]);
  // R18: scored or not, Matières keep the one subject order (coefficient,
  // then name) so the list never reshuffles; the % on each row says which
  // is weakest.
  const orderedSubjects = subjects;

  // Entraînement du jour / today's calendar item (Mon plan), one row.
  const cal = useStudyCalendar();
  // R12: the bottom primary is the ONE shared "today" (hooks/useToday), so it
  // matches Home in every state: Mesurer mon niveau, Reprendre mid-diagnostic,
  // the weakest-chapter set on the result day, the daily, Mon plan once done.
  const today = useToday(cal);
  const tk = today.today?.kind ?? null;
  const diagnosticFirst = tk === 'diagnostic' || tk === 'diagnostic-resume';
  const startTodayShared = () => { tapLight(); void today.start(navigation, { inExamsStack: true }); };
  const todayItem = cal.todayItem;
  const dailyDone = cal.daily.done;
  // The real size of today's set (adaptive), the same numbers Home shows.
  const dailySize = todayDailySize(cal.daily);
  const dailyCount = dailySize.count;
  const dailyMinutes = dailySize.minutes;
  const todayTitle = todayItem?.kind === 'mock' && todayItem.subject
    ? t(`Examen blanc${META_SEP}${subjectDisplayName(todayItem.subject)}`, `Egzamen blan${META_SEP}${subjectDisplayName(todayItem.subject)}`)
    : todayItem?.kind === 'bacBlanc' ? t('Bac blanc', 'Bak blan') : t('Entraînement du jour', 'Antrènman jodi a');
  // Done = a small dot + "Fait" (status as dot + label, never a glyph).
  const todayIsDone = todayItem && (todayItem.kind === 'mock' || todayItem.kind === 'bacBlanc') ? cal.isDone(todayItem.date) : !!dailyDone;
  const todaySub = todayIsDone
    ? (dailyDone && todayItem?.kind !== 'mock' && todayItem?.kind !== 'bacBlanc'
      ? // R18: a comma, not " / ", so the score's own slash reads as a fraction.
      t(`Fait, ${dailyDone.correct}/${dailyDone.total}`, `Fèt, ${dailyDone.correct}/${dailyDone.total}`)
      : t('Fait', 'Fèt'))
    : todayItem?.kind === 'mock' || todayItem?.kind === 'bacBlanc'
      ? t(`${Math.round((todayItem.minutes || 120) / 60)} h`, `${Math.round((todayItem.minutes || 120) / 60)} è`)
      : t(`${dailyCount} questions${META_SEP}${dailyMinutes} min`, `${dailyCount} kesyon${META_SEP}${dailyMinutes} min`);
  const todaySubNode = todayIsDone ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
      {/* R18: done is a success status, so the dot is success green. */}
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{todaySub}</Text>
    </View>
  ) : todaySub;

  // A tapped plan reminder opens today's item (App.tsx: plan-* → { startToday }).
  const startParam = (useRoute() as any).params?.startToday as number | undefined;
  const handledStart = React.useRef<number | undefined>(undefined);
  React.useEffect(() => {
    if (!startParam || handledStart.current === startParam || !todayItem || cal.daily.core.length === 0) return;
    handledStart.current = startParam;
    if (!todayIsDone) void today.start(navigation, { inExamsStack: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startParam, todayItem, cal.daily.core.length]);

  const packs = usePackSummary('exam');
  const practiceRow = (
    <ValueRow
      icon={Zap}
      title={t('Quiz rapides', 'Quiz rapid')}
      subtitle={offLevel && gradeShort ? t(`Pas d’examen national en ${gradeShort}`, `Pa gen egzamen nasyonal an ${gradeShort}`) : undefined}
      onPress={openQuizzes}
      accessibilityLabel={t('Quiz rapides', 'Quiz rapid')}
    />
  );

  // What the bottom primary does: today's item, Mon plan once it is done, or
  // quick quizzes where there is no daily.
  const hasDaily = DAILY_PRACTICE_ENABLED && !offLevel;
  // The diagnostic (or its Reprendre) leads everywhere; 7ᵉ–NS III have no
  // daily, so Quiz rapides; otherwise whatever useToday resolves.
  const primaryKind: 'today' | 'quiz' | null = !today.today ? null
    : diagnosticFirst ? 'today' : !hasDaily ? 'quiz' : 'today';

  const resumePct = resume && resume.total > 0 ? Math.min(100, Math.round((resume.answered / resume.total) * 100)) : null;

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView alwaysBounceVertical={false} ref={scrollRef} className="flex-1" contentContainerStyle={[{ paddingBottom: actionBarSpace(insets.bottom) + EXAMS_FADE }, centerColumn]} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PageTitle style={{ flex: 1 }}>{t('Examens', 'Egzamen yo')}</PageTitle>
          {/* The builder is a power tool: a header icon, not the primary (R8). */}
          <IconButton icon={Plus} color={colors.ink} accessibilityLabel={t('Créer un examen', 'Kreye yon egzamen')} onPress={openBuilder} />
          <IconButton icon={History} color={colors.ink} edge="right" accessibilityLabel={t('Mes résultats', 'Rezilta mwen yo')}
            onPress={() => { tapLight(); navigation.navigate('ExamHistory'); }} />
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {/* Level switch — the student's own (or next) level preselected. */}
          {/* Level tabs, and on Bac the filière as one compact selector on the
              same line (R8: no second row of tabs at rest). */}
          <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <View accessibilityRole="tablist" style={{ flex: 1, minWidth: 0 }}>
              <Tabs<LevelId>
                items={LEVELS.map((l) => ({ key: l.id, label: t(l.label, l.labelHt) }))}
                value={level}
                onChange={(k) => { levelTouched.current = true; tapLight(); setLevel(k); setTrackOpen(false); }}
              />
            </View>
            {daysInTabs ? (
              <Text
                numberOfLines={1}
                accessibilityLabel={t(`${readinessExam === '9e' ? '9e' : 'Bac'} dans ${examDays} jours`, `${readinessExam === '9e' ? '9yèm' : 'Bak'} nan ${examDays} jou`)}
                style={{ paddingLeft: 12, fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] }}
              >
                {level === 'terminale' && shownTracks.length > 0 ? `${examDays} j` : daysShort}
              </Text>
            ) : null}
            {level === 'terminale' && shownTracks.length > 0 ? (
              <Press
                onPress={() => { tapLight(); setTrackOpen((o) => !o); }}
                accessibilityRole="button"
                accessibilityState={{ expanded: trackOpen }}
                accessibilityLabel={t(`Filière : ${trackLabel}. Changer`, `Filyè : ${trackLabel}. Chanje`)}
                hitSlop={{ top: 4, bottom: 4, left: 8 }}
                style={({ pressed }) => ({ minHeight: 44, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.55 : 1 })}
              >
                <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.azure }}>{trackLabel}</Text>
                <ChevronDown color={colors.azure} size={16} strokeWidth={2} style={trackOpen ? { transform: [{ rotate: '180deg' }] } : undefined} />
              </Press>
            ) : null}
          </View>

          {/* Filière options, inline while the selector is open. */}
          {level === 'terminale' && trackOpen ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 20 }}>
              {[{ code: 'all', shortLabel: t('Toutes', 'Tout') }, ...shownTracks].map((tr) => {
                const on = trackView === tr.code;
                return (
                  <TouchableOpacity
                    key={tr.code}
                    onPress={() => pickTrack(tr.code)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={tr.shortLabel}
                    hitSlop={{ left: 8, right: 8 }}
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <Text style={{ fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 19, color: on ? colors.azure : colors.muted }}>{tr.shortLabel}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* École visée (Université): plain text options like the filières,
              each with its paper count; small schools under "Autres". */}
          {level === 'university' && schoolChoices.options.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 20 }}>
              {[{ key: ALL_SCHOOLS, short: t('Toutes les écoles', 'Tout lekòl'), long: '', count: 0 }, ...schoolChoices.options].map((o) => {
                const on = activeSchool === o.key;
                return (
                  <TouchableOpacity
                    key={o.key}
                    onPress={() => pickSchool(o.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={o.count ? `${o.long || o.short}, ${t(`${o.count} sujets`, `${o.count} sijè`)}` : o.short}
                    hitSlop={{ left: 8, right: 8 }}
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <Text style={{ fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 19, color: on ? colors.azure : colors.muted }}>
                      {o.short}
                      {o.count ? <Text style={{ fontSize: 13, color: colors.faint }}>{`  ${o.count}`}</Text> : null}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Examen en cours — one hairline row: ring, paper, Reprendre. */}
          {resume ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, marginTop: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {resumePct != null ? <ProgressRing value={resumePct} size={40} label={`${resumePct}`} onSurface={false} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink }}>{resume.title}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
                  {metaLine(resume.context, resumeMeta)}
                </Text>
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

          {offLevel ? <View style={{ marginTop: 8 }}>{practiceRow}</View> : null}

          {/* Today, once done: one quiet line with its score. Before that the
              bottom primary is the only start (R10: never two starts). */}
          {hasDaily && todayIsDone ? (
            <ValueRow
              icon={todayItem?.kind === 'mock' || todayItem?.kind === 'bacBlanc' ? FileText : Target}
              title={todayTitle}
              subtitle={todaySubNode}
              accessibilityLabel={`${todayTitle}, ${todaySub}`}
              last
              style={{ marginTop: 8 }}
            />
          ) : null}

          {/* Prêt pour le Bac — a compact strip (Ted: "way too big"); tap →
              Ma préparation, the per-subject page. */}
          {showStrip && !offLevel ? (
            prep.isLoading ? (
              <Skeleton width="100%" height={88} radius={CORNER} style={{ marginTop: 16 }} />
            ) : (
              prep.overall != null ? (
              <Press
                onPress={openPreparation}
                accessibilityRole="button"
                accessibilityLabel={t(`Prêt pour ${examName} : ${prep.overall} %, objectif ${readinessTarget}. Voir ma préparation${examDays != null ? `. ${examDays} jours avant l’examen` : ''}`, `Prè pou ${examName} : ${prep.overall} %, objektif ${readinessTarget}. Wè preparasyon mwen`)}
                style={({ pressed }) => ({ marginTop: 16, backgroundColor: colors.surface, borderRadius: CORNER, paddingHorizontal: 16, paddingVertical: 12, opacity: pressed ? 0.8 : 1 })}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Label>{t(`Prêt pour ${examName}`, `Prè pou ${examName}`)}</Label>
                  {examDays != null ? (
                    <Label>{`${examDays} j`}</Label>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}>
                  <StatNumber value={prep.overall} unit="%" size={28} style={{ flex: 1 }} />
                  <Label tone="accent">{t(`Objectif ${readinessTarget}`, `Objektif ${readinessTarget}`)}</Label>
                  <ChevronRight color={colors.faint} size={18} strokeWidth={2} />
                </View>
                <Meter value={prep.overall} target={readinessTarget} height={4} style={{ marginTop: 10 }} />
              </Press>
              ) : (
              /* No score yet: the days sit in the tab row (R18), so only the
                 diagnostic link remains, and only when the bottom primary
                 does not already say it. */
              diagnosticFirst ? null : (
              <Press
                onPress={openDiagnostic}
                accessibilityRole="button"
                accessibilityLabel={t('Mesurer mon niveau', 'Mezire nivo mwen')}
                style={({ pressed }) => ({ marginTop: 10, minHeight: 44, flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.55 : 1 })}
              >
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{t('Mesurer mon niveau', 'Mezire nivo mwen')}</Text>
              </Press>
              )
              )
            )
          ) : null}

          {/* Matières — readiness per subject on the right when it exists. */}
          <SectionTitle
            title={t('Matières', 'Matyè')}
            style={{ marginTop: 24 }}
          />
          {catalog == null ? (
            <View>
              {Array.from({ length: 5 }).map((_, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}>
                  <Skeleton width={20} height={20} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton width="50%" height={16} />
                    <Skeleton width="30%" height={12} />
                  </View>
                </View>
              ))}
            </View>
          ) : catalogFailed && subjects.length === 0 ? (
            <InlineError
              message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
              onRetry={() => { setCatalog(null); setCatalogAttempt((n) => n + 1); }}
            />
          ) : subjects.length === 0 ? (
            <Label size={15}>{t('Aucun sujet pour ce niveau.', 'Pa gen sijè pou nivo sa a.')}</Label>
          ) : (
            orderedSubjects.map((s) => {
              const name = subjectDisplayName(s.subject);
              const count = t(`${s.count} sujet${s.count === 1 ? '' : 's'}`, `${s.count} sijè`);
              const pct = showSubjectReadiness ? (pctBySubject.get(s.subject) ?? null) : undefined;
              const weak = pct != null ? (weakBySubject.get(normalizeSubject(s.subject)) ?? 0) : 0;
              const verify = pct != null ? (verifyBySubject.get(normalizeSubject(s.subject)) ?? 0) : 0;
              // R24: a scored row's status is a dot + its word. Amber (needs
              // action) for "2 à travailler" / "1 à vérifier" (work first, then
              // the pending check); green "À jour" only with neither left. Only
              // once the diagnostic summary is read, so it never flashes on load.
              const statusText = weak > 0 ? t(`${weak} à travailler`, `${weak} pou travay`)
                : verify > 0 ? t(`${verify} à vérifier`, `${verify} pou verifye`)
                : t('À jour', 'Ajou');
              const showStatus = pct != null && diagSummary.loaded;
              const statusColor = weak > 0 || verify > 0 ? colors.warn : colors.success;
              return (
                <ValueRow
                  key={s.subject}
                  icon={subjectIcon(s.subject)}
                  title={name}
                  // Scored (R12): the % on the right, the status as the meta.
                  // Unscored subjects (and guests) show the count only (R14).
                  subtitle={showStatus ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
                      <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{statusText}</Text>
                    </View>
                  ) : count}
                  // Only true data: an unscored subject shows no number and no bar.
                  value={pct != null ? String(pct) : undefined}
                  valueSuffix={pct != null ? ' %' : undefined}
                  valueBelow={pct != null ? <MiniBar value={pct} width={56} style={{ marginTop: 6 }} /> : undefined}
                  onPress={() => openSubject(s.subject)}
                  accessibilityLabel={[name, pct != null ? t(`prêt à ${pct} pour cent`, `prè a ${pct} pousan`) : '', showStatus ? statusText : count].filter(Boolean).join(', ')}
                  // R8: no rules between Matières rows; the icon rows separate.
                  last
                />
              );
            })
          )}

          {/* La dernière session — that year's paper in each subject. */}
          {recent.length > 0 ? (
            <>
              <SectionTitle title={t(`Session ${latestYear}`, `Sesyon ${latestYear}`)} action={t('Tous les sujets', 'Tout sijè yo')} onAction={openAll} />
              {recent.map((p, i) => {
                const name = subjectDisplayName(p.subject);
                const meta = [
                  p.session && p.session !== String(p.year) ? p.session : '',
                  p.minutes ? durationLabel(p.minutes, t) : '',
                  p.questions ? t(`${p.questions} questions`, `${p.questions} kesyon`) : '',
                ].filter(Boolean).join(META_SEP);
                return (
                  <ValueRow
                    key={p.examId}
                    icon={subjectIcon(p.subject)}
                    title={name}
                    subtitle={meta || undefined}
                    onPress={() => { tapLight(); navigation.navigate('ExamOverview', { level, examId: p.examId }); }}
                    accessibilityLabel={`${name} ${p.year}${meta ? `, ${meta}` : ''}`}
                    last={i === recent.length - 1}
                  />
                );
              })}
            </>
          ) : null}

          <View style={{ marginTop: 28 }}>
            {!offLevel ? practiceRow : null}
            {/* Hors ligne: revision packs kept on the phone (no video). */}
            <ValueRow
              icon={CloudDownload}
              title={t('Hors ligne', 'San entènèt')}
              subtitle={packs.subtitle || undefined}
              onPress={() => navigation.navigate('OfflinePacks', {
                kind: 'exam',
                level: ({ terminale: 'baccalaureat', university: 'universite', '9e': '9eme_af' } as Record<string, string>)[level] ?? 'baccalaureat',
              })}
              accessibilityLabel={[t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. ')}
              last
            />
          </View>
        </View>
      </ScrollView>

      {/* Bottom bar (R10): ONE start for today, named like everywhere else.
          Guest before the diagnostic: Mesurer mon niveau. Done for today:
          Mon plan alone. No daily (7ᵉ–NS III): Quiz rapides. */}
      <ActionBar
        fade={EXAMS_FADE}
        secondary={(primaryKind === 'today' && (tk === 'daily' || tk === 'weak-set')) || primaryKind === 'quiz'
          ? { label: t('Mon plan', 'Plan mwen'), icon: Calendar, onPress: openPlan } : undefined}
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
    </SafeAreaView>
  );
}
