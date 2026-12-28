/**
 * Entraînement du jour, as a hook for Home, Examens and Mon plan.
 *
 *   status   'todo' | 'done' (+ score) for today, from the local done flag
 *   start()  builds (or reopens) today's 10-question paper and opens it in
 *            the exam take flow, "Résultat immédiat", no timer
 *
 * Data: the catalog index + real papers (fetchSingleExam, so downloaded packs
 * work offline), readiness (weakest subjects), the profile Matières
 * (users.favorite_subjects), the série's coefficients, the saved école visée
 * (Université), and the student's earlier results for re-tries.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import useStore from '../contexts/store';
import { TRACK_COEFFICIENTS, examLandingLevel } from '../config/trackConfig';
import { normalizeSubject, flattenQuestions, isListedExam } from '../utils/examUtils';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { listRecentExamResults } from '../services/userActivity';
import { queryKeys } from '../lifecycle/queryKeys';
import { readinessExamForGrade } from '../utils/examReadiness';
import { useExamPreparation } from './useExamPreparation';
import { useProfileDetails } from './useProfileDetails';
import { SUBJECT_META } from '../utils/subjectMeta';
import { entryMatchesLevel, isCustomExamId, subjectBanks } from '../utils/customExam';
import { paperInTrack } from '../utils/examTracks';
import { paperInSchool, schoolOptions, schoolStorageKey, ALL_SCHOOLS } from '../utils/examSchools';
import { hashSeed, mulberry32, seededShuffle } from '../utils/seededDraw';
import {
  buildDailyExam, candidatesFromPaper, dailyDoneKey, dailyExamId, dailyFocus, localDateKey, missedFromResult,
  mockReadinessBySubject, type DailyCandidate, type MockReadiness,
} from '../utils/dailyPractice';

export type DailyDone = { examId: string; correct: number; total: number; pct: number; at: number };
type LevelId = 'terminale' | '9e' | 'university';

const LEVEL_OF_EXAM: Record<string, LevelId> = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };

export function useDailyPractice() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const exam = readinessExamForGrade(grade);
  const level: LevelId = LEVEL_OF_EXAM[examLandingLevel(grade) ?? 'baccalaureat'] ?? 'terminale';
  const prep = useExamPreparation(exam);
  const details = useProfileDetails(uid);
  const date = localDateKey();
  const examId = dailyExamId(uid, date);

  const { data: index } = useQuery({ queryKey: ['exam-catalog-index-raw'], queryFn: fetchCatalogIndex, staleTime: Infinity });
  const { data: results } = useQuery({
    queryKey: queryKeys.examResults(uid),
    queryFn: () => listRecentExamResults(uid as string, 300),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  // Today's done flag (re-read on focus: the take flow writes it on submit).
  const [done, setDone] = useState<DailyDone | null>(null);
  const readDone = useCallback(() => {
    AsyncStorage.getItem(dailyDoneKey(uid, date)).then((raw) => setDone(raw ? JSON.parse(raw) : null)).catch(() => setDone(null));
  }, [uid, date]);
  useEffect(readDone, [readDone]);
  useFocusEffect(React.useCallback(() => { readDone(); }, [readDone]));

  // Pré-fac: the Profil "Université visée" (users.target_school) first, else
  // the Examens › Université school filter.
  const [storedSchool, setStoredSchool] = useState<string>(ALL_SCHOOLS);
  useEffect(() => { AsyncStorage.getItem(schoolStorageKey(uid)).then((v) => v && setStoredSchool(v)).catch(() => {}); }, [uid]);
  const school = details.targetSchool || storedSchool;

  // The papers this student can draw from: their level, série / école.
  const pool = useMemo(() => {
    const ofLevel = (index ?? []).filter((e: any) => isListedExam(e) && entryMatchesLevel(e, level));
    const others = level === 'university' ? schoolOptions(ofLevel).others : [];
    return ofLevel.filter((e: any) => (level === 'terminale' ? paperInTrack(e, track) : level === 'university' ? paperInSchool(e, school, others) : true));
  }, [index, level, track, school]);

  const core = useMemo(() => {
    const co: Record<string, number> = level === 'terminale' && track ? ((TRACK_COEFFICIENTS as any)[track] ?? {}) : {};
    const banks = subjectBanks(pool, level, 1, 0.08);
    const avail = banks.map((b) => b.subject);
    const byCoeff = Object.keys(co).filter((s) => avail.includes(s)).sort((a, b) => (co[b] ?? 1) - (co[a] ?? 1));
    return [...byCoeff, ...avail.filter((s) => !byCoeff.includes(s))];
  }, [pool, level, track]);

  const favorites = useMemo(
    () => (details.subjects ?? []).map((c) => SUBJECT_META[c]?.name).filter(Boolean) as string[],
    [details.subjects],
  );

  const mockReady: Record<string, MockReadiness> = useMemo(
    () => mockReadinessBySubject((results ?? []) as any[], (x) => normalizeSubject(x)),
    [results],
  );

  const focus = useMemo(() => dailyFocus({
    scored: prep.rows.filter((r) => r.pct != null).map((r) => [r.subject, r.pct as number]),
    favorites, core, available: new Set(core), date,
  }), [prep.rows, favorites, core, date]);

  const [busy, setBusy] = useState(false);

  /** Build (or reopen) today's paper. Returns its id, or null when the bank is empty. */
  const prepare = useCallback(async (): Promise<string | null> => {
    const existing = await fetchSingleExam(examId).catch(() => null);
    if (existing?.sections?.length) return examId;
    const seed = `${uid || 'guest'}:${date}`;
    const rng = mulberry32(hashSeed(`papers:${seed}`));
    const wanted = [...focus.weak, ...focus.preferred, ...core].filter((s, i, a) => a.indexOf(s) === i).slice(0, 5);
    const pools: Record<string, DailyCandidate[]> = {};
    for (const s of wanted) {
      const papers = seededShuffle(pool.filter((e: any) => normalizeSubject(e?.subject ?? '') === s), rng).slice(0, 3);
      const got = await Promise.all(papers.map((e: any) => fetchSingleExam(String(e.exam_id ?? e.id)).catch(() => null)));
      pools[s] = got.filter(Boolean).flatMap((p: any) => candidatesFromPaper(p, s));
    }
    // Re-tries: the wrong answers of the 3 latest real papers of this level.
    const missed: DailyCandidate[] = [];
    const recent = ((results ?? []) as any[]).filter((r) => !isCustomExamId(r.exam_id ?? r.id) && Array.isArray(r.results)
      && r.results.some((x: any) => x?.status === 'incorrect')).slice(0, 3);
    for (const r of recent) {
      const paper = await fetchSingleExam(String(r.exam_id ?? r.id)).catch(() => null);
      if (!paper || !entryMatchesLevel(paper, level)) continue;
      missed.push(...missedFromResult(flattenQuestions(paper), r.results, normalizeSubject(paper.subject ?? ''), String(paper.exam_id ?? r.id)));
    }
    const built = buildDailyExam({ pools, missed, focus, core, seed, examId, level });
    if (!built.sections.length) return null;
    await registerLocalExam(built);
    return examId;
  }, [examId, uid, date, focus, core, pool, results, level]);

  const start = useCallback(async (open: (examId: string, level: LevelId) => void) => {
    if (busy) return false;
    setBusy(true);
    try {
      const id = await prepare();
      if (!id) return false;
      open(id, level);
      return true;
    } finally {
      setBusy(false);
    }
  }, [busy, prepare, level]);

  return { date, examId, level, done, busy, focus, core, mockReady, school: school === ALL_SCHOOLS ? null : school, start };
}

/**
 * Practice questions per subject over the last 14 days and whether each is
 * "prêt pour un examen blanc" (MOCK_READY), without building today's paper:
 * for Ma préparation and a subject's page.
 */
export function useMockReadiness(): Record<string, MockReadiness> {
  const uid = useStore((s) => s.user?.uid ?? null);
  const { data: results } = useQuery({
    queryKey: queryKeys.examResults(uid),
    queryFn: () => listRecentExamResults(uid as string, 300),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });
  return useMemo(() => mockReadinessBySubject((results ?? []) as any[], (x) => normalizeSubject(x)), [results]);
}
