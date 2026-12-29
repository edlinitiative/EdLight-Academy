/**
 * Mon Bac (Examens tab root, SPEC §3): everything the page shows, as ONE view
 * model, so the screen only lays it out.
 *
 *   exam       resolveMyExam(class, filière, école visée)
 *   standing   the hero: ≈ n/20, n %, n j, or nothing (utils/monBac standingOf)
 *   plan       this week + today's item + the next Bac blanc / mock (Mon plan)
 *   mock       the examen blanc paper (a real paper, its year / duration / points)
 *   subjects   the scope's subjects with papers, R18 order, coef + status
 *   annales    papers per year in scope
 *   setup      what the sheet should ask and whether it auto-opens
 *
 * Light mode (`exam.own` false: 7e, 8e, NS1–NS3, no grade): no readiness, no
 * plan, no mock; standing.mode 'none'. Shares the react-query caches of
 * useExamPreparation / useDailyPractice (same keys), so it costs no extra
 * download.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, subjectDisplayName } from '../utils/examUtils';
import { listRecentExamResults } from '../services/userActivity';
import { queryKeys } from '../lifecycle/queryKeys';
import { useSkills } from '../services/skillStore';
import { buildPreparation, daysUntilExam, mockExamTarget, type Preparation } from '../utils/examReadiness';
import { paperInTrack } from '../utils/examTracks';
import { ALL_SCHOOLS, schoolStorageKey } from '../utils/examSchools';
import { trackCoefficients, type Coefficients } from '../components/courses/subjectOrder';
import {
  resolveMyExam, scopeFilter, readinessScopeOf, standingOf, subjectsInScope, paperCountsInScope,
  annalesByYear, subjectNote20, entryYear, type MyExam, type Annales, type StandingMode,
} from '../utils/monBac';
import { setupKey, shouldAutoOpenSetup, markSetupSeen } from '../utils/monBacSetup';
import { workCountBySubject, verifyCountBySubject, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { schoolExamDate } from '../data/schoolExamDates';
import { localDateKey } from '../utils/dailyPractice';
import { daysBetween, type CalendarItem, type WeekDay } from '../utils/studyCalendar';
import { useStudyCalendar } from './useStudyCalendar';
import { useMockReadiness } from './useDailyPractice';
import { useProfileDetails, useReadinessTarget } from './useProfileDetails';
import { useOnboardingSurface } from '../onboarding/onboardingState';
import { usePublishStanding } from '../services/standingPublisher';

export type MonBac = {
  exam: MyExam;
  loading: { catalog: boolean; readiness: boolean };
  catalogFailed: boolean; retryCatalog: () => void;
  standing: { mode: StandingMode;
              estimate20?: number; pct?: number; daysLeft: number | null;
              target20: number | null; targetPct: number; excluded: string[] };
  plan: { week: WeekDay[]; todayItem: CalendarItem | null; dailyDone: { correct: number; total: number } | null;
          dailyCount: number; dailyMinutes: number;
          next: { kind: 'bacBlanc' | 'mock'; date: string; subject?: string } | null } | null; // null in light mode
  mock: { examId: string; subject: string; year: number | null; minutes: number | null;
          points: number | null; ready: boolean } | null;
  subjects: Array<{ subject: string; coef: number | null; papers: number;
                    pct: number | null; note20: number | null; questions: number;
                    weak: number; verify: number; statusLoaded: boolean }>;
  annales: { years: Array<{ year: string; count: number }>; modeles: number; total: number };
  setup: { missing: MyExam['missing']; autoOpen: boolean; markSeen: () => void;
           /** Re-read the école visée after the sheet saved it (additive, see VIEWMODEL-CHANGES.md). */
           refresh: () => void };
};

const EMPTY_PREP: Preparation = { overall: null, rows: [], exams: 0 };
const EMPTY_ANNALES: Annales = { years: [], modeles: 0, total: 0 };

/** The école visée: the phone's copy (Examens school / sheet) first, then users.target_school. */
function useTargetSchool(uid: string | null): { school: string | null; refresh: () => void; details: ReturnType<typeof useProfileDetails> } {
  const details = useProfileDetails(uid);
  const [stored, setStored] = useState<string | null>(null);
  const read = useCallback(() => {
    let live = true;
    AsyncStorage.getItem(schoolStorageKey(uid))
      .then((v) => { if (live) setStored(v && v !== ALL_SCHOOLS ? v : null); })
      .catch(() => {});
    return () => { live = false; };
  }, [uid]);
  useEffect(read, [read]);
  useFocusEffect(useCallback(() => read(), [read]));
  return { school: stored ?? (uid ? details.targetSchool : null), refresh: read, details };
}

/**
 * The part of Mon Bac the subject page shares (hooks/useMonBacSubject): the
 * exam, its scope, the catalog, the readiness rows and the hero's mode.
 * No plan, no calendar: cheap to call from a second screen.
 */
export function useMonBacCore() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const { school, refresh: refreshSchool, details } = useTargetSchool(uid);
  const targetPct = useReadinessTarget();
  const today = localDateKey();

  const exam = useMemo(() => resolveMyExam({ grade, track, school }), [grade, track, school]);
  const inScope = useMemo(() => scopeFilter(exam), [exam]);
  const coefficients: Coefficients = useMemo(() => (exam.kind === 'bac' ? trackCoefficients(exam.track) : {}), [exam]);
  const hasCoef = Object.keys(coefficients).length > 0;

  // ── Catalog ──────────────────────────────────────────────────────────────
  const catalogQ = useQuery({ queryKey: ['exam-catalog-index-raw'], queryFn: fetchCatalogIndex, staleTime: Infinity });
  const index = useMemo(() => (Array.isArray(catalogQ.data) ? (catalogQ.data as any[]) : []), [catalogQ.data]);
  const retryCatalog = useCallback(() => { void catalogQ.refetch(); }, [catalogQ]);

  // ── Readiness (own exam only) ────────────────────────────────────────────
  const resultsQ = useQuery({
    queryKey: queryKeys.examResults(uid),
    queryFn: () => listRecentExamResults(uid as string, 300),
    enabled: !!uid && exam.own,
    staleTime: 5 * 60 * 1000,
  });
  const results = useMemo(() => (resultsQ.data ?? []) as any[], [resultsQ.data]);
  const skills = useSkills(uid);
  const scope = useMemo(() => readinessScopeOf(exam), [exam]);
  const paperCounts = useMemo(() => paperCountsInScope(index, inScope, normalizeSubject), [index, inScope]);

  // Same inputs as useExamPreparation (série table, else the scope's
  // subjects with papers; hideWithoutPapers), so the % matches Home's strip.
  const prepInputs = useMemo(() => {
    if (!exam.own || index.length === 0) return null;
    const subjects = hasCoef ? Object.keys(coefficients) : Object.keys(paperCounts);
    return {
      exam: exam.kind, results, index, subjects, coefficients,
      normalize: (x: string) => normalizeSubject(x), hideWithoutPapers: true, ...scope,
    };
  }, [exam, index, results, coefficients, hasCoef, paperCounts, scope]);
  const prep = useMemo<Preparation>(
    () => (prepInputs ? buildPreparation({ ...prepInputs, skills, withLastAt: true }) : EMPTY_PREP),
    [prepInputs, skills],
  );

  const daysLeft = useMemo(() => {
    if (!exam.own) return null;
    if (exam.kind === 'concours') {
      const d = schoolExamDate(exam.school, today);
      return d ? daysBetween(today, d) : null;
    }
    return daysUntilExam(exam.kind);
  }, [exam, today]);

  const standing = useMemo<MonBac['standing']>(() => {
    const s = exam.own
      ? standingOf({ rows: prep.rows, coefficients, paperCounts, overall: prep.overall, daysLeft })
      : { mode: 'none' as const, excluded: [] };
    return {
      ...s,
      daysLeft,
      target20: s.mode === 'estimate' ? details.targetScore ?? null : null,
      targetPct,
    };
  }, [exam.own, prep, coefficients, paperCounts, daysLeft, details.targetScore, targetPct]);

  // Top X % (SPEC-PERCENTILE): the student's own standing, once a day, once the rows are real.
  usePublishStanding(uid, exam, prep.rows, index.length > 0 && resultsQ.isSuccess);

  return {
    uid, exam, inScope, scope, coefficients, hasCoef, index, catalogQ, retryCatalog, resultsQ, results,
    skills, paperCounts, prepInputs, prep, daysLeft, standing, refreshSchool,
    /** Note visée (/20) whatever the hero's mode (Bac blanc report's "Objectif"). */
    targetScore: details.targetScore ?? null,
  };
}

export function useMonBac(): MonBac {
  const {
    uid, exam, inScope, scope, coefficients, hasCoef, index, catalogQ, retryCatalog, resultsQ,
    skills, prep, standing, refreshSchool,
  } = useMonBacCore();
  const gradeChosen = useStore((s) => s.gradeChosen);
  const onboarding = useOnboardingSurface();

  // ── Plan ─────────────────────────────────────────────────────────────────
  const cal = useStudyCalendar();
  const plan = useMemo<MonBac['plan']>(() => {
    if (!exam.own) return null;
    const bb = cal.items.find((c) => c.kind === 'bacBlanc');
    const mk = bb ? null : cal.items.find((c) => c.kind === 'mock');
    const nx = bb ?? mk;
    const done = cal.daily.done;
    return {
      week: cal.week,
      todayItem: cal.todayItem,
      dailyDone: done ? { correct: Number(done.correct) || 0, total: Number(done.total) || 0 } : null,
      dailyCount: cal.daily.todayCount,
      dailyMinutes: cal.daily.todayMinutes,
      next: nx ? { kind: nx.kind as 'bacBlanc' | 'mock', date: nx.date, ...(nx.subject ? { subject: nx.subject } : {}) } : null,
    };
  }, [exam.own, cal.items, cal.week, cal.todayItem, cal.daily.done, cal.daily.todayCount, cal.daily.todayMinutes]);

  // ── Examen blanc ─────────────────────────────────────────────────────────
  const mockReady = useMockReadiness();
  const mock = useMemo<MonBac['mock']>(() => {
    if (!exam.own || index.length === 0) return null;
    const target = mockExamTarget({
      rows: prep.rows, index, exam: exam.kind, normalize: (x: string) => normalizeSubject(x),
      inTrack: (e) => (exam.kind === 'bac' ? paperInTrack(e, exam.track) : true), ...scope,
    });
    let entry: any = null;
    if (target.kind === 'overview') entry = index.find((e) => String(e?.exam_id ?? e?.id) === target.examId) ?? null;
    else if (target.kind === 'browser') {
      // The newest listed paper of that subject in scope (a timed one first in a tie).
      entry = index
        .filter((e) => inScope(e) && normalizeSubject(String(e?.subject ?? '')) === target.subject)
        .sort((a, b) => entryYear(b) - entryYear(a) || (Number(b?.duration_minutes) > 0 ? 1 : 0) - (Number(a?.duration_minutes) > 0 ? 1 : 0))[0] ?? null;
    }
    if (!entry) return null;
    const subject = target.kind === 'landing' ? '' : target.subject;
    const minutes = Number(entry.duration_minutes);
    const points = Number(entry.total_points);
    return {
      examId: String(entry.exam_id ?? entry.id),
      subject,
      year: entryYear(entry) || null,
      minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
      // Totals are only comparable at the Bac (100 on 510 papers).
      points: exam.kind === 'bac' && points === 100 ? 100 : null,
      ready: !!mockReady[subject]?.ready,
    };
  }, [exam, index, prep.rows, scope, inScope, mockReady]);

  // ── Subjects ─────────────────────────────────────────────────────────────
  const diag = useDiagnosticSummary();
  const weak = useMemo(() => (exam.own ? workCountBySubject(diag.summary, skills, normalizeSubject) : new Map<string, number>()), [exam.own, diag.summary, skills]);
  const verify = useMemo(() => (exam.own ? verifyCountBySubject(diag.summary, skills, normalizeSubject) : new Map<string, number>()), [exam.own, diag.summary, skills]);
  const subjects = useMemo<MonBac['subjects']>(() => {
    const rowOf = new Map(prep.rows.map((r) => [r.subject, r]));
    return subjectsInScope(index, inScope, coefficients, normalizeSubject, subjectDisplayName).map(({ subject, papers }) => {
      const r = exam.own ? rowOf.get(subject) : undefined;
      const pct = r?.pct ?? null;
      const questions = r?.questions ?? 0;
      return {
        subject,
        coef: hasCoef ? coefficients[subject] ?? null : null,
        papers,
        pct,
        // MB2 (2): a subject's own /20 needs 20 answered questions (the hero's gate is unchanged).
        note20: standing.mode === 'estimate' ? subjectNote20(pct, questions) : null,
        questions,
        weak: weak.get(subject) ?? 0,
        verify: verify.get(subject) ?? 0,
        statusLoaded: exam.own && diag.loaded,
      };
    });
  }, [index, inScope, coefficients, hasCoef, exam.own, prep.rows, standing.mode, weak, verify, diag.loaded]);

  const annales = useMemo(() => (index.length ? annalesByYear(index, inScope) : EMPTY_ANNALES), [index, inScope]);

  // ── Setup sheet ──────────────────────────────────────────────────────────
  const [flag, setFlag] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    setFlag(null);
    AsyncStorage.getItem(setupKey(uid)).then((v) => { if (live) setFlag(v != null); }).catch(() => { if (live) setFlag(true); });
    return () => { live = false; };
  }, [uid]);
  const markSeen = useCallback(() => { setFlag(true); void markSetupSeen(uid); }, [uid]);
  const autoOpen = shouldAutoOpenSetup({ missing: exam.missing, flag, gradeChosen, onboardingBusy: onboarding !== 'none' });

  return {
    exam,
    loading: {
      catalog: catalogQ.isLoading,
      readiness: exam.own && (catalogQ.isLoading || (!!uid && resultsQ.isLoading)),
    },
    catalogFailed: catalogQ.isError,
    retryCatalog,
    standing,
    plan,
    mock,
    subjects,
    annales,
    setup: { missing: exam.missing, autoOpen, markSeen, refresh: refreshSchool },
  };
}
