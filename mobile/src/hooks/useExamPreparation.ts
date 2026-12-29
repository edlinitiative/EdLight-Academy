/**
 * "Ma préparation": readiness for the student's exam (Bac or 9e AF), per
 * subject, from their own submitted papers of that level. Shares the
 * react-query caches of useReadiness (same keys), so opening the page after
 * the Examens tab costs no extra download.
 */
import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { TRACK_COEFFICIENTS } from '../config/trackConfig';
import { normalizeSubject, isListedExam } from '../utils/examUtils';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { listRecentExamResults } from '../services/userActivity';
import { queryKeys } from '../lifecycle/queryKeys';
import { buildPreparation, subjectAttempts, mockExamTarget, levelPaperCounts, type ReadinessExam, type Preparation, type SubjectAttempt, type MockExamTarget } from '../utils/examReadiness';
import { paperInTrack } from '../utils/examTracks';
import { buildReadinessHistory, type ReadinessHistory } from '../utils/examReadinessHistory';
import { useSkills } from '../services/skillStore';

export type ExamPreparationData = Preparation & {
  isLoading: boolean;
  /** Readiness over time, overall and per subject (same formula). */
  history: ReadinessHistory;
  /** Scored papers behind a subject, newest first. */
  attemptsFor: (subject: string) => SubjectAttempt[];
  /** Where "Examen blanc" goes — never an empty list. */
  mockTarget: MockExamTarget;
  /** Listed papers per subject at the exam's level. */
  paperCounts: Record<string, number>;
};

export function useExamPreparation(exam: ReadinessExam | null): ExamPreparationData {
  const uid = useStore((s) => s.user?.uid ?? null);
  const track = useStore((s) => s.track);
  // Skills are local-first, so a guest's diagnostic and dailies give a
  // readiness too, and every practice answer moves it (utils/examReadiness).
  const skills = useSkills(uid);

  const { data: index, isLoading: indexLoading } = useQuery({
    queryKey: ['exam-catalog-index-raw'],
    queryFn: fetchCatalogIndex,
    staleTime: Infinity,
    enabled: !!exam,
  });
  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: queryKeys.examResults(uid),
    queryFn: () => listRecentExamResults(uid as string, 300),
    enabled: !!uid && !!exam,
    staleTime: 5 * 60 * 1000,
  });

  const inputs = useMemo(() => {
    if (!exam) return null;
    const coefficients: Record<string, number> = exam === 'bac' && track ? ((TRACK_COEFFICIENTS as any)[track] ?? {}) : {};
    // The exam's subjects: the série's table for the Bac when known, else
    // every subject the catalog has papers in for that level.
    let subjects = Object.keys(coefficients);
    if (subjects.length === 0) {
      const re = exam === 'bac' ? /bac|terminale/i : /9/;
      const set = new Set<string>();
      for (const e of index ?? []) {
        if (!isListedExam(e) || !re.test(String(e?.level ?? e?.niveau ?? ''))) continue;
        const s = normalizeSubject(e?.subject ?? '');
        if (s && s !== 'Autre') set.add(s);
      }
      subjects = Array.from(set);
    }
    return { exam, results: (results ?? []) as any[], index: (index ?? []) as any[], subjects, coefficients, normalize: (x: string) => normalizeSubject(x), hideWithoutPapers: true };
  }, [exam, results, index, track]);

  const prep = useMemo<Preparation>(() => (inputs ? buildPreparation({ ...inputs, skills }) : { overall: null, rows: [], exams: 0 }), [inputs, skills]);
  const history = useMemo<ReadinessHistory>(() => (inputs ? buildReadinessHistory(inputs) : { overall: [], bySubject: {} }), [inputs]);
  const attemptsFor = useCallback(
    (subject: string) => (inputs ? subjectAttempts({ ...inputs, subject }) : []),
    [inputs],
  );

  const mockTarget = useMemo<MockExamTarget>(() => (inputs
    ? mockExamTarget({ rows: prep.rows, index: inputs.index, exam: inputs.exam, normalize: inputs.normalize, inTrack: (e) => (inputs.exam === 'bac' ? paperInTrack(e, track) : true) })
    : { kind: 'landing' }), [inputs, prep.rows, track]);

  const paperCounts = useMemo(() => (inputs ? levelPaperCounts(inputs.index, inputs.exam, inputs.normalize) : {}), [inputs]);

  return { ...prep, history, attemptsFor, mockTarget, paperCounts, isLoading: !!exam && (indexLoading || (!!uid && resultsLoading)) };
}
