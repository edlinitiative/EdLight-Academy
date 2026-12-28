/**
 * Entraînement du jour, as a hook for Home, Examens and Mon plan.
 *
 *   done     today's score once finished (local flag, works signed out)
 *   ranked   the student's subjects, most worth practising first:
 *            (1 − readiness) × série coefficient (studyCalendar
 *            rankStudySubjects); Mon plan freezes it per week
 *   size     { count, minutes } of TODAY's set (todayDailySize): the one
 *            number every surface shows ("10 questions / 15 min")
 *   start(open, { subject })
 *            builds (or reopens) today's 10 questions around `subject` (the
 *            plan's subject of the day; default: ranked[0]) and opens them
 *            in the exam take flow, "Résultat immédiat", no timer
 *
 * Selection (utils/dailyPractice): the skill model (services/skillStore:
 * weakest / near-mastery / maintenance skills) and the merged review pile
 * (utils/review: past-exam `ex:` items + quiz-bank Révision items). Questions
 * come from real papers (fetchSingleExam, so downloaded packs work offline).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import useStore from '../contexts/store';
import { TRACK_COEFFICIENTS, examLandingLevel } from '../config/trackConfig';
import { normalizeSubject, flattenQuestions, isListedExam } from '../utils/examUtils';
import { withContexts } from '../utils/questionContext';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { listRecentExamResults } from '../services/userActivity';
import { queryKeys } from '../lifecycle/queryKeys';
import { readinessExamForGrade } from '../utils/examReadiness';
import { useExamPreparation } from './useExamPreparation';
import { useProfileDetails, dailyMinutesKey } from './useProfileDetails';
import { entryMatchesLevel, subjectBanks } from '../utils/customExam';
import { paperInTrack } from '../utils/examTracks';
import { paperInSchool, schoolOptions, schoolStorageKey, ALL_SCHOOLS } from '../utils/examSchools';
import { hashSeed, mulberry32, seededShuffle } from '../utils/seededDraw';
import {
  buildDailyExam, candidatesFromPaper, dailyDoneKey, dailyExamId, dailySkillPlan, localDateKey, quizRowAsExamQuestion,
  parseBacBlancFocus, bacBlancFocusKey,
  mockReadinessBySubject, dailyCountForMinutes, dailyMinutesFor, dailyMix, dailyNeedsRebuild, isComebackDay, reviewStandIn,
  COMEBACK_COUNT, todayDailySize, dailySizeKey, dailySeenKey, parseSeenLog, recordSeen, seenSet, recordAnswered, recentlyAnswered, staleDailyIndices, swapDailyQuestions, type DailyCandidate, type MockReadiness,
} from '../utils/dailyPractice';
import { examDraftKey } from '../../../shared/examDraft';
import { pickQuizSibling } from '../utils/similarQuestions';
import { toPracticeCard } from '../utils/practiceCards';
import { rankStudySubjects } from '../utils/studyCalendar';
import { skillReadinessBySubject } from '../utils/examReadiness';
import { skillsOf, useSkills } from '../services/skillStore';
import { subjectOfCode, quizBankChapterId } from '../utils/skills';
import { dueExamQuestionIds, dueQuestionIds, reviewStep, type ReviewMap } from '../utils/review';
import { questionKey } from '../utils/similarQuestions';
import { loadAppData } from '../services/dataService';
import { useQueryClient } from '@tanstack/react-query';
import { readDiagnosticSummary, pendingVerifyChapters, pendingVerifyTargets, promotedVerifyTargets, markVerifyUncheckable } from '../utils/diagnosticSummary';
import { questionRefsOfChapter, isPractisableRef } from '../data/questionChapters';

/**
 * One answer log for every practice set (R24): the take screen notes each
 * question answered in a daily, a weak or chapter set, Au Bac, "3 de plus",
 * a re-ask or a re-test. The daily then swaps out what was answered in the
 * last 2 days (dailyPractice recentlyAnswered). Same store as the served log.
 */
export async function noteAnswered(uid: string | null | undefined, keys: string[]): Promise<void> {
  const ks = keys.filter(Boolean);
  if (!ks.length) return;
  const key = dailySeenKey(uid);
  const log = parseSeenLog(await AsyncStorage.getItem(key).catch(() => null));
  await AsyncStorage.setItem(key, JSON.stringify(recordAnswered(log, ks))).catch(() => {});
}

export type DailyDone = { examId: string; correct: number; total: number; pct: number; at: number };
type LevelId = 'terminale' | '9e' | 'university';

const LEVEL_OF_EXAM: Record<string, LevelId> = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };

export function useDailyPractice() {
  const uid = useStore((s) => s.user?.uid ?? null);
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const isCreole = useStore((s) => s.language) === 'ht';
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

  // "Temps par jour" (Profil): the set's length follows it, ≈ 1.5 min a
  // question; unset = 10. Guests keep it on the phone only.
  const [storedMinutes, setStoredMinutes] = useState<number | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(dailyMinutesKey(uid)).then((v) => setStoredMinutes(v ? Number(v) || null : null)).catch(() => {});
  }, [uid, details.dailyMinutes]);
  const count = dailyCountForMinutes(details.dailyMinutes ?? storedMinutes);
  const minutes = dailyMinutesFor(count);

  // Back after 2+ missed plan days (Mon plan's done marks, kept by
  // useStudyCalendar under edlight:calendar:<uid|guest>): today's set is the
  // short "On reprend" (COMEBACK_COUNT questions).
  const [comeback, setComeback] = useState(false);
  const readComeback = useCallback(() => {
    AsyncStorage.getItem(`edlight:calendar:${uid || 'guest'}`).then((raw) => {
      const saved = raw ? JSON.parse(raw) : null;
      setComeback(isComebackDay({ done: saved?.done ?? {}, today: date, start: saved?.start?.date ?? null }));
    }).catch(() => setComeback(false));
  }, [uid, date]);
  useEffect(readComeback, [readComeback]);
  const todayCount = comeback ? Math.min(count, COMEBACK_COUNT) : count;
  // Today's real size, kept on the phone for the reminder sent without a plan
  // (services/notificationService scheduleFallbackDaily).
  useEffect(() => {
    AsyncStorage.setItem(dailySizeKey(uid), JSON.stringify({ count, minutes })).catch(() => {});
  }, [uid, count, minutes]);

  // The papers this student can draw from: their level, série / école.
  const pool = useMemo(() => {
    const ofLevel = (index ?? []).filter((e: any) => isListedExam(e) && entryMatchesLevel(e, level));
    const others = level === 'university' ? schoolOptions(ofLevel).others : [];
    return ofLevel.filter((e: any) => (level === 'terminale' ? paperInTrack(e, track) : level === 'university' ? paperInSchool(e, school, others) : true));
  }, [index, level, track, school]);

  const coefficients = useMemo<Record<string, number>>(
    () => (level === 'terminale' && track ? ((TRACK_COEFFICIENTS as any)[track] ?? {}) : {}),
    [level, track],
  );
  /** Subjects with enough questions at this level / série / école. */
  const core = useMemo(() => subjectBanks(pool, level, 1, 0.08).map((b) => b.subject), [pool, level]);

  const mockReady: Record<string, MockReadiness> = useMemo(
    () => mockReadinessBySubject((results ?? []) as any[], (x) => normalizeSubject(x)),
    [results],
  );

  // Readiness per subject: the exam readiness (papers + skills) when the
  // student has a national exam, else the skill model alone.
  const skills = useSkills(uid);
  const pct = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [s, r] of Object.entries(skillReadinessBySubject(skills, (x) => normalizeSubject(x)))) out[s] = r.pct;
    for (const r of prep.rows) if (r.pct != null) out[r.subject] = r.pct;
    return out;
  }, [skills, prep.rows]);
  const hasData = Object.keys(pct).some((s) => core.includes(s));
  const ranked = useMemo(() => rankStudySubjects({ available: core, coefficients, pct, track }), [core, coefficients, pct, track]);

  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  /**
   * Build (or reopen) today's paper around `lead`. Returns its id, or null
   * when the bank is empty.
   */
  const prepare = useCallback(async (leadIn?: string | null): Promise<string | null> => {
    const existing = await fetchSingleExam(examId).catch(() => null);
    const seenKey = dailySeenKey(uid);
    const seenLog = parseSeenLog(await AsyncStorage.getItem(seenKey).catch(() => null));
    // R24: questions of the saved paper answered in another practice set since
    // it was built (last 2 days) are swapped out before it is served.
    let keepStarted: { paper: any; stale: number[] } | null = null;
    if (existing?.sections?.length) {
      // Saved under older rules and untouched today: rebuilt below.
      const doneRaw = await AsyncStorage.getItem(dailyDoneKey(uid, date)).catch(() => null);
      const draftRaw = await AsyncStorage.getItem(examDraftKey(examId)).catch(() => null);
      let answeredHere = new Set<number>();
      try { answeredHere = new Set(Object.keys(JSON.parse(draftRaw || 'null')?.answers ?? {}).map(Number)); } catch { /* unreadable draft */ }
      const started = !!doneRaw || answeredHere.size > 0;
      const stale = doneRaw ? [] : staleDailyIndices(existing, seenLog, { builtAt: Number(existing?.built_at) || 0, answeredHere });
      if (!dailyNeedsRebuild(existing, { started })) {
        if (!stale.length) return examId;
        if (started) keepStarted = { paper: existing, stale };
        // Untouched: rebuilt below (fresh questions first).
      }
    }
    const lead = leadIn && core.includes(leadIn) ? leadIn : ranked[0];
    if (!lead) return null;
    const seed = `${uid || 'guest'}:${date}`;
    const rng = mulberry32(hashSeed(`papers:${seed}`));
    const norm = (x: string) => normalizeSubject(x);
    // The diagnostic's "à vérifier" chapters: a check question of each opens
    // the day (at most 2) until answered; a missed check makes the chapter
    // "à travailler" (first in the weak slots). R14 decision 1.
    const summary = await readDiagnosticSummary(uid);
    const skillMap = skillsOf(uid);
    const exclude = pendingVerifyChapters(summary, skillMap);
    // Mon Bac phase 2: the last Bac blanc's costliest chapters (14 days).
    const focus = parseBacBlancFocus(await AsyncStorage.getItem(bacBlancFocusKey(uid)).catch(() => null), Date.now(), norm);
    const plan = dailySkillPlan({
      skills: skillMap, lead, available: core, normalize: norm, count: todayCount, exclude,
      checks: pendingVerifyTargets(summary, skillMap, norm),
      promoted: promotedVerifyTargets(summary, skillMap, norm),
      focus,
    });
    const reviewSlots = dailyMix(todayCount).review;
    const fallback = ranked.filter((s) => s !== lead);

    // Questions: more papers for the day's subject (to find its chapters),
    // two for each other subject a target names, and the next plan subject.
    const subjects = [lead, ...plan.near.map((t) => t.subject), ...plan.maintenance.map((t) => t.subject), fallback[0]]
      .filter((s, i, a) => !!s && a.indexOf(s) === i).slice(0, 4) as string[];
    const pools: Record<string, DailyCandidate[]> = {};
    const read = new Set<string>();
    for (const s of subjects) {
      const papers = seededShuffle(pool.filter((e: any) => normalizeSubject(e?.subject ?? '') === s), rng).slice(0, s === lead ? (count > 12 ? 6 : 4) : (count > 12 ? 3 : 2));
      const got = await Promise.all(papers.map((e: any) => { read.add(String(e.exam_id ?? e.id)); return fetchSingleExam(String(e.exam_id ?? e.id)).catch(() => null); }));
      pools[s] = got.filter(Boolean).flatMap((p: any) => candidatesFromPaper(p, s));
    }
    // Check and promoted chapters (any subject): the student's papers that
    // hold the most practisable questions of that chapter (the tags map).
    const inPool = new Set(pool.map((e: any) => String(e?.exam_id ?? e?.id ?? '')));
    for (const t of [...plan.check, ...plan.weak.filter((w) => w.subject !== lead)]) {
      if (!t.chapterId) continue;
      const refs = questionRefsOfChapter(t.chapterId)
        .filter((r) => inPool.has(r.examId) && !read.has(r.examId) && r.indices.some((i) => isPractisableRef(r.examId, i)))
        .sort((a, b) => b.indices.length - a.indices.length || a.examId.localeCompare(b.examId))
        .slice(0, 2);
      const got = await Promise.all(refs.map((r) => { read.add(r.examId); return fetchSingleExam(r.examId).catch(() => null); }));
      pools[t.subject] = [...(pools[t.subject] ?? []), ...got.filter(Boolean).flatMap((p: any) => candidatesFromPaper(p, t.subject))];
    }

    const recent = recentlyAnswered(seenLog);
    // R26: the check always runs. Its fallback when the papers hold no
    // gradable question of the chapter: a course question of that unit (the
    // quiz bank shares the "<code>:<unit>" chapter ids).
    const loadApp = () => queryClient.fetchQuery({ queryKey: ['appData'], queryFn: loadAppData, staleTime: 5 * 60 * 1000 }).catch(() => null);
    const checkPools: Record<string, DailyCandidate[]> = {};
    if (plan.check.length) {
      const app: any = await loadApp();
      for (const t of plan.check) {
        if (!t.chapterId) continue;
        checkPools[t.chapterId] = ((app?.quizBank?.raw ?? []) as any[])
          .filter((row) => quizBankChapterId(String(row?.subject_code ?? row?.course_code ?? ''), row?.unit_no ?? row?.Chapter_Number) === t.chapterId)
          .map((row) => quizRowAsExamQuestion(row))
          .filter(Boolean)
          .map((q) => ({ subject: t.subject, q, examId: 'quiz-bank' }));
      }
    }
    // Reviews: the due pile, one merged list (past-exam items first).
    const review = ((useStore.getState() as any).review ?? {}) as ReviewMap;
    const reviews: DailyCandidate[] = [];
    const papers = new Map<string, any>();
    for (const id of dueExamQuestionIds(review)) {
      if (reviews.length >= reviewSlots) break;
      const e = review[id];
      if (!e?.examId) continue;
      if (!papers.has(e.examId)) papers.set(e.examId, await fetchSingleExam(e.examId).catch(() => null));
      const paper = papers.get(e.examId);
      if (!paper) continue;
      const q = withContexts(flattenQuestions(paper) as any[], paper).find((x) => questionKey(x) === id.slice(3));
      if (!q) continue;
      const original: DailyCandidate = { subject: e.subject || norm(paper.subject ?? ''), q, examId: e.examId };
      // From the 3-day return on, a question like it (same chapter) stands in.
      const pool = [...(pools[original.subject] ?? []), ...candidatesFromPaper(paper, original.subject)];
      const used = new Set(reviews.map((r) => questionKey(r.q)));
      // Answered in another set in the last 2 days: a question like it instead (R24).
      reviews.push(reviewStandIn({ id, entry: e, original, pool, seed, exclude: used, force: recent.has(questionKey(q)) }));
    }
    const cardIds = dueQuestionIds(review);
    if (reviews.length < reviewSlots && cardIds.length) {
      const app: any = await loadApp();
      const byId = new Map<string, any>();
      for (const row of app?.quizBank?.raw ?? []) if (row?.id) byId.set(String(row.id), row);
      for (const id of cardIds) {
        if (reviews.length >= reviewSlots) break;
        const missed = byId.get(id);
        // From the 3-day return on, a sibling of the same chapter stands in.
        const usable = (r: any) => { const c = toPracticeCard(r, 0); return !!c && c.gradable !== false; };
        const sib = missed && reviewStep(review[id]) >= 2
          ? pickQuizSibling(missed, app?.quizBank?.raw ?? [], { exclude: new Set(Object.keys(review)), seed, usable })
          : null;
        const row = sib ?? missed;
        const q = row ? quizRowAsExamQuestion(row, id) : null;
        if (!q) continue;
        const subject = norm(subjectOfCode(review[id]?.subjectCode ?? row?.subject_code ?? '') || lead);
        reviews.push({ subject, q, examId: 'quiz-bank' });
      }
    }

    // R16: questions served in the last 14 days go last (fresh items first);
    // R24: those answered in any practice set in the last 2 days after them.
    const fresh = buildDailyExam({
      pools, reviews, plan, lead, fallback, seed, examId, level, count: todayCount, comeback, seen: seenSet(seenLog), recent, checkPools,
      ...(comeback ? { title: isCreole ? 'Ann rekòmanse' : 'On reprend' } : {}),
    });
    // A check chapter with no gradable question anywhere leaves the plan (and
    // Home / Examens / Cours) instead of staying "à vérifier" forever (R26).
    if (fresh.checks_missing?.length) await markVerifyUncheckable(uid, fresh.checks_missing);
    if (keepStarted) {
      // A started paper keeps its answered questions where they are; only the
      // stale open ones change (positions kept, so the draft still fits).
      const { paper, swapped } = swapDailyQuestions(keepStarted.paper, keepStarted.stale, fresh, recent);
      if (swapped) {
        const next = { ...paper, built_at: Date.now() };
        await registerLocalExam(next);
        await AsyncStorage.setItem(seenKey, JSON.stringify(recordSeen(parseSeenLog(await AsyncStorage.getItem(seenKey).catch(() => null)), next))).catch(() => {});
      }
      return examId;
    }
    if (!fresh.sections.length) return null;
    const built = { ...fresh, built_at: Date.now() };
    await registerLocalExam(built);
    await AsyncStorage.setItem(seenKey, JSON.stringify(recordSeen(parseSeenLog(await AsyncStorage.getItem(seenKey).catch(() => null)), built))).catch(() => {});
    return examId;
  }, [examId, uid, date, core, ranked, pool, level, queryClient, todayCount, comeback, isCreole]);

  const start = useCallback(async (open: (examId: string, level: LevelId) => void, opts?: { subject?: string | null }) => {
    if (busy) return false;
    setBusy(true);
    try {
      const id = await prepare(opts?.subject);
      if (!id) return false;
      open(id, level);
      return true;
    } finally {
      setBusy(false);
    }
  }, [busy, prepare, level]);

  return { date, examId, level, done, busy, count, minutes, comeback, todayCount, todayMinutes: dailyMinutesFor(todayCount), size: todayDailySize({ todayCount, todayMinutes: dailyMinutesFor(todayCount) }), ranked, hasData, core, coefficients, mockReady, school: school === ALL_SCHOOLS ? null : school, start };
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
