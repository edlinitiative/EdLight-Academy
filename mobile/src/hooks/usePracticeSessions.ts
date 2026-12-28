/**
 * Practice sets built from the skill model, opened in the exam take flow
 * ("Résultat immédiat", no timer), like the Entraînement du jour:
 *
 *   openSimilar(target)    "3 de plus comme celle-ci" after a wrong answer
 *   openMistakes(paper)    "S'entraîner sur mes erreurs" from a result
 *   openExamReview()       the due past-exam mistakes (review pile), with
 *                          siblings for the later rungs of the ladder
 *   useDiagnostic()        "Mesurer mon niveau": 20 questions across the
 *                          student's subjects that seed the skill records
 *
 * Each builder fetches a few real papers of the same subject and level
 * (fetchSingleExam, so offline packs work), picks with utils/similarQuestions,
 * registers the paper locally and hands its id to `open`.
 */
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { isListedExam, normalizeLevel, normalizeSubject, flattenQuestions } from '../utils/examUtils';
import { entryMatchesLevel, subjectBanks } from '../utils/customExam';
import { hashSeed, mulberry32, seededShuffle } from '../utils/seededDraw';
import { paperInTrack } from '../utils/examTracks';
import { TRACK_COEFFICIENTS, examLandingLevel } from '../config/trackConfig';
import { loadQuestionStats } from '../services/answerEventsService';
import {
  selectSimilar, buildMistakesSet, buildDiagnosticSet, buildPracticePaper, candidatesOfPaper, questionKey, retestPick, practiceExamId,
  type QuestionCandidate, type CrowdStats,
} from '../utils/similarQuestions';
import { dueExamQuestionIds, reviewStep, type ReviewMap } from '../utils/review';
import { localDateKey } from '../utils/dailyPractice';
import { chaptersOfQuestion, chapterInfo, questionRefsOfChapter, isPractisableRef } from '../data/questionChapters';
import { gradableFirst } from '../utils/gradable';

export type LevelId = 'terminale' | '9e' | 'university';
export type OpenPaper = (examId: string, level: LevelId) => void;

const LEVEL_OF_EXAM: Record<string, LevelId> = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };

/** Landing level id of a paper (or of the student's grade when unknown). */
export function levelIdOf(exam: any, fallback?: string | null): LevelId {
  const lv = normalizeLevel(String(exam?.level ?? ''));
  if (LEVEL_OF_EXAM[lv]) return LEVEL_OF_EXAM[lv];
  if (fallback === 'terminale' || fallback === '9e' || fallback === 'university') return fallback;
  return 'terminale';
}

/** The student's own landing level (from their grade), e.g. for the review paper. */
export function currentLevelId(): LevelId {
  return LEVEL_OF_EXAM[examLandingLevel((useStore.getState() as any).grade) ?? 'baccalaureat'] ?? 'terminale';
}

const t = (fr: string, ht: string) => ((useStore.getState() as any).language === 'ht' ? ht : fr);

/** Candidate questions from up to `maxPapers` papers of `subject` at `level`. */
async function poolFor(subject: string, level: LevelId, seed: string, maxPapers = 4, avoidExamId?: string): Promise<QuestionCandidate[]> {
  const index = await fetchCatalogIndex().catch(() => [] as any[]);
  const track = (useStore.getState() as any).track;
  const rng = mulberry32(hashSeed(`pool:${seed}:${subject}`));
  const papers = seededShuffle(
    (index ?? []).filter((e: any) => isListedExam(e) && entryMatchesLevel(e, level)
      && normalizeSubject(e?.subject ?? '') === subject
      && (level !== 'terminale' || !track || paperInTrack(e, track))),
    rng,
  );
  // The missed paper last: siblings from other sessions first.
  papers.sort((a: any, b: any) => Number(String(a.exam_id ?? a.id) === avoidExamId) - Number(String(b.exam_id ?? b.id) === avoidExamId));
  const got = await Promise.all(papers.slice(0, maxPapers).map((e: any) => fetchSingleExam(String(e.exam_id ?? e.id)).catch(() => null)));
  return got.filter(Boolean).flatMap((p: any) => candidatesOfPaper(p, subject, level));
}

/** Crowd stats for a handful of keys (best effort). */
async function statsFor(cands: QuestionCandidate[]): Promise<CrowdStats> {
  const keys = Array.from(new Set(cands.map((c) => questionKey(c.q)).filter(Boolean))).slice(0, 40);
  return keys.length ? loadQuestionStats(keys).catch(() => ({})) : {};
}

/** Similar picks, sharpened with crowd difficulty on a short list. */
async function similarWithStats(target: QuestionCandidate, pool: QuestionCandidate[], n: number, seed: string, exclude?: Set<string>) {
  const shortList = selectSimilar(target, pool, { n: Math.max(n * 4, 12), seed, exclude });
  const stats = await statsFor([target, ...shortList]);
  return selectSimilar(target, shortList, { n, seed, stats, exclude });
}

/** "3 de plus comme celle-ci". Returns the paper id, or null when nothing similar exists. */
export async function prepareSimilar(target: QuestionCandidate, n = 3): Promise<string | null> {
  const seed = `${questionKey(target.q)}:${Date.now()}`;
  const level = (target.level as LevelId) || 'terminale';
  const pool = await poolFor(target.subject, level, seed, 4, target.examId);
  const picks = await similarWithStats(target, pool, n, seed);
  if (!picks.length) return null;
  const paper = buildPracticePaper({ items: picks, kind: 'similar', seed, level, title: t('Questions similaires', 'Kesyon ki sanble') });
  await registerLocalExam(paper);
  return paper.exam_id;
}

/**
 * "S'entraîner sur mes erreurs" for a graded paper: its missed questions
 * (incorrect / partial) plus 2 siblings each, at most 12.
 */
export async function prepareMistakes({ exam, examId, questions, results, subjectAt, level, max = 12, siblingsOnly = false }: {
  exam: any;
  examId: string;
  questions: any[];
  results: any[];
  subjectAt: (i: number) => string;
  level?: string | null;
  /** At most this many questions ("3 de plus sur mes erreurs" = 3). */
  max?: number;
  /** New siblings only, not the missed questions again (falls back to them when none). */
  siblingsOnly?: boolean;
}): Promise<string | null> {
  const lv = levelIdOf(exam, level);
  const missed: QuestionCandidate[] = [];
  questions.forEach((q, i) => {
    const s = results?.[i]?.status;
    if (s !== 'incorrect' && s !== 'partial') return;
    missed.push({ q, examId: String(q?._source?.exam_id ?? examId), subject: subjectAt(i), level: lv, index: i });
  });
  if (!missed.length) return null;
  const seed = `mistakes:${examId}:${Date.now()}`;
  const subjects = Array.from(new Set(missed.map((m) => m.subject).filter(Boolean)));
  const pool = (await Promise.all(subjects.map((s) => poolFor(s, lv, seed, 3, examId)))).flat();
  const stats = await statsFor(missed);
  const all = buildMistakesSet({ missed, pool, perMissed: 2, max: siblingsOnly ? 12 + missed.length : max, stats, seed });
  const missedSet = new Set(missed);
  const fresh = siblingsOnly ? all.filter((c) => !missedSet.has(c)) : all;
  const items = (fresh.length ? fresh : all).slice(0, max);
  if (!items.length) return null;
  const paper = buildPracticePaper({ items, kind: 'mistakes', seed, level: lv, title: t('Mes erreurs', 'Erè mwen yo') });
  await registerLocalExam(paper);
  return paper.exam_id;
}

/**
 * The due past-exam mistakes (review pile `ex:` entries), at most `max`.
 * Rungs 0–1 re-ask the question itself; from rung 2 (the 3- and 7-day returns)
 * a sibling stands in for it, so the ladder checks transfer, not memory of one
 * answer. A sibling's outcome is credited to the missed question.
 */
export async function prepareExamReview(max = 10): Promise<string | null> {
  const review = (useStore.getState() as any).review as ReviewMap;
  const ids = dueExamQuestionIds(review).slice(0, max * 2); // room to skip written ones
  if (!ids.length) return null;
  const level = levelIdOf(null, LEVEL_OF_EXAM[examLandingLevel((useStore.getState() as any).grade) ?? 'baccalaureat']);
  const seed = `review:${localDateKey()}:${ids.join(',')}`;
  const papers = new Map<string, any>();
  const items: QuestionCandidate[] = [];
  const used = new Set<string>();
  for (const id of ids) {
    const e = review[id];
    const examId = e?.examId;
    if (!examId) continue;
    if (!papers.has(examId)) papers.set(examId, await fetchSingleExam(examId).catch(() => null));
    const paper = papers.get(examId);
    if (!paper) continue;
    const subject = e?.subject || normalizeSubject(paper.subject ?? '');
    const stemHash = id.slice(3);
    const flat = flattenQuestions(paper) as any[];
    const i = flat.findIndex((q) => questionKey(q) === stemHash);
    if (i < 0) continue;
    const original: QuestionCandidate = { q: flat[i], examId, subject, level, index: i };
    if (reviewStep(e) >= 2) {
      const pool = await poolFor(subject, level, seed, 3, examId);
      const [sib] = selectSimilar(original, pool, { n: 1, seed, exclude: used });
      if (sib) { used.add(questionKey(sib.q)); items.push({ ...sib, reviewFor: id }); continue; }
    }
    used.add(stemHash);
    items.push(original);
  }
  // A due written answer stays due; at most 2 come back in one set.
  const set = gradableFirst(items, max, (c) => c.q);
  if (!set.length) return null;
  const paper = buildPracticePaper({ items: set, kind: 'review', seed, level, title: t('Erreurs à revoir', 'Erè pou revize') });
  await registerLocalExam(paper);
  return paper.exam_id;
}

/**
 * A short set on one weak skill (Home "À travailler"): questions of that
 * chapter when exam questions carry chapter tags, topped up (or replaced,
 * while untagged) by questions of its subject at the student's level.
 */
export async function prepareSkillPractice(skill: { chapterId?: string; subject?: string; title?: string }, n = 5): Promise<string | null> {
  const subject = skill.subject || chapterInfo(skill.chapterId)?.subject;
  if (!subject) return null;
  const paper = await buildSkillPaper({ ...skill, subject }, n, `skill:${skill.chapterId || subject}:${Date.now()}`);
  if (!paper) return null;
  await registerLocalExam(paper);
  return paper.exam_id;
}

/** The skill set as a paper (see prepareSkillPractice); null when the bank has nothing. */
async function buildSkillPaper(skill: { chapterId?: string; subject: string; title?: string }, n: number, seed: string): Promise<any | null> {
  const { subject } = skill;
  const level = currentLevelId();
  const pool = await poolFor(subject, level, seed, 6);
  const rng = mulberry32(hashSeed(seed));
  const inChapter = (c: QuestionCandidate) => !!skill.chapterId && chaptersOfQuestion(c.q, { examId: c.examId, index: c.index }).includes(skill.chapterId);
  const ordered = [...seededShuffle(pool.filter(inChapter), rng), ...seededShuffle(pool.filter((c) => !inChapter(c)), rng)];
  const seen = new Set<string>();
  const unique: QuestionCandidate[] = [];
  for (const c of ordered) {
    const k = questionKey(c.q);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(c);
  }
  // Auto-gradable first (the chapter's, then its subject's), at most 2 written to top up.
  const items = gradableFirst(unique, n, (c) => c.q);
  if (!items.length) return null;
  return buildPracticePaper({ items, kind: 'similar', seed, level, title: skill.title || subject });
}

/** Questions in the check set of an "à vérifier" chapter (R12 decision 2). */
export const DIAGNOSTIC_CHECK_COUNT = 5;

/**
 * The check set of a diagnostic "à vérifier" chapter (a single miss): 5
 * questions of that chapter, before it can enter the plan (utils/diagnosticSummary).
 */
export function prepareDiagnosticCheck(w: { chapterId?: string; subject?: string; label?: string; title?: string }): Promise<string | null> {
  return prepareSkillPractice({ chapterId: w.chapterId, subject: w.subject, title: w.title || w.label }, DIAGNOSTIC_CHECK_COUNT);
}

/** Paper id of the day's weakest-chapter set (stable for the day: same set from every tab). */
export function weakSetExamId(uid: string | null | undefined, date: string = localDateKey()): string {
  return practiceExamId('similar', `weakset:${uid || 'guest'}:${date}`);
}

/**
 * The diagnostic result day's set (R12 decision 1): `n` questions of the
 * weakest chapter, which IS that day's Entraînement du jour. Built once per
 * day under weakSetExamId and reopened as is afterwards, so Home and Examens
 * start the very same set; the paper carries `countsAsDaily`, so finishing
 * it (half answered, dailyCountsAsDone) marks the daily done in ExamTake.
 */
export async function prepareWeakSet(
  target: { chapterId?: string; subject?: string; title?: string },
  n: number,
  opts: { uid?: string | null; date?: string } = {},
): Promise<string | null> {
  const uid = opts.uid === undefined ? ((useStore.getState() as any).user?.uid ?? null) : opts.uid;
  const date = opts.date ?? localDateKey();
  const examId = weakSetExamId(uid, date);
  const existing = await fetchSingleExam(examId).catch(() => null);
  if (existing?.sections?.length) return examId;
  const subject = target.subject || chapterInfo(target.chapterId)?.subject;
  if (!subject) return null;
  const paper = await buildSkillPaper({ ...target, subject }, Math.max(1, Math.round(n)), `weakset:${uid || 'guest'}:${date}`);
  if (!paper) return null;
  await registerLocalExam({ ...paper, countsAsDaily: true });
  return paper.exam_id;
}

/**
 * The re-test served after "Revoir la leçon" (utils/teachLoop): one
 * auto-gradable question of the missed question's chapter, from the papers
 * of the student's level that hold the most practisable questions of that
 * chapter (the tags map), else from a few papers of the subject. Null when
 * the question has no chapter or the chapter nothing else to offer.
 */
export async function pickRetest(target: QuestionCandidate, exclude: Set<string>): Promise<QuestionCandidate | null> {
  const chapters = chaptersOfQuestion(target.q, { examId: target.examId, index: target.index });
  if (!chapters.length) return null;
  const level = (target.level as LevelId) || currentLevelId();
  const seed = `retest:${questionKey(target.q)}:${localDateKey()}`;
  const index = await fetchCatalogIndex().catch(() => [] as any[]);
  const entries = new Map<string, any>((index ?? []).map((e: any) => [String(e?.exam_id ?? e?.id ?? ''), e]));
  const rng = mulberry32(hashSeed(seed));
  const refs = seededShuffle(chapters.flatMap((ch) => questionRefsOfChapter(ch)), rng)
    .map((r) => ({ ...r, indices: r.indices.filter((i) => isPractisableRef(r.examId, i)) }))
    .filter((r) => r.indices.length && r.examId !== target.examId && (() => { const e = entries.get(r.examId); return !!e && isListedExam(e) && entryMatchesLevel(e, level); })())
    .sort((a, b) => b.indices.length - a.indices.length)
    .slice(0, 3);
  let pool: QuestionCandidate[] = [];
  for (const r of refs) {
    const paper = await fetchSingleExam(r.examId).catch(() => null);
    if (!paper) continue;
    const want = new Set(r.indices);
    pool.push(...candidatesOfPaper(paper, normalizeSubject(paper.subject ?? '') || target.subject, level).filter((c) => c.index != null && want.has(c.index)));
  }
  if (!pool.length) pool = await poolFor(target.subject, level, seed, 4, target.examId);
  return retestPick(target, pool, { seed, exclude });
}

// ── Diagnostic ───────────────────────────────────────────────────────────────

export const DIAGNOSTIC_COUNT = 20;
export const diagnosticDoneKey = (uid: string | null | undefined) => `edlight:diagnostic:${uid || 'guest'}`;
export type DiagnosticDone = { examId: string; correct: number; total: number; pct: number; at: number };
/** Diagnostic length shown before it starts ("20 questions / 25 min"). */
export const DIAGNOSTIC_MINUTES = 25;

/**
 * Owner of a guest's local draft of the diagnostic (no account, so no
 * Firestore copy): ExamTake writes the device mirror under it and restores
 * it, so a half-done diagnostic resumes at the right question and Home /
 * Examens can say "Q 7/20". Never a real uid, so a mirror written as a guest
 * is never restored into an account (shared/examDraft readLocalExamDraft).
 * Only the diagnostic: any other guest paper still restarts.
 */
export const GUEST_DRAFT_OWNER = 'guest:local';
export function draftOwnerFor(uid: string | null | undefined, exam: { diagnostic?: unknown } | null | undefined): string | null {
  return uid || (exam?.diagnostic ? GUEST_DRAFT_OWNER : null);
}

/** The student's subjects for the diagnostic, by série coefficient, then the bank's order. */
export function diagnosticSubjects(index: any[], level: LevelId, track: string | null | undefined, max = 6): string[] {
  const pool = (index ?? []).filter((e: any) => isListedExam(e) && entryMatchesLevel(e, level) && (level !== 'terminale' || !track || paperInTrack(e, track)));
  const avail = subjectBanks(pool, level, 1, 0.08).map((b) => b.subject);
  const co: Record<string, number> = level === 'terminale' && track ? ((TRACK_COEFFICIENTS as any)[track] ?? {}) : {};
  const byCoeff = Object.keys(co).filter((s) => avail.includes(s)).sort((a, b) => (co[b] ?? 1) - (co[a] ?? 1));
  return [...byCoeff, ...avail.filter((s) => !byCoeff.includes(s))].slice(0, max);
}

/** Build the 20-question diagnostic for the current student. */
export async function prepareDiagnostic(): Promise<{ examId: string; level: LevelId } | null> {
  const s = useStore.getState() as any;
  const level = LEVEL_OF_EXAM[examLandingLevel(s.grade) ?? 'baccalaureat'] ?? 'terminale';
  const index = await fetchCatalogIndex().catch(() => [] as any[]);
  const subjects = diagnosticSubjects(index, level, s.track);
  if (!subjects.length) return null;
  const seed = `diagnostic:${s.user?.uid ?? 'guest'}:${localDateKey()}`;
  const pools: Record<string, QuestionCandidate[]> = {};
  for (const subj of subjects) pools[subj] = await poolFor(subj, level, seed, 2);
  const shortStats = await statsFor(Object.values(pools).flat());
  const items = buildDiagnosticSet({ pools, subjects, count: DIAGNOSTIC_COUNT, stats: shortStats, seed });
  if (!items.length) return null;
  const paper = buildPracticePaper({ items, kind: 'diagnostic', seed, level, title: t('Mesurer mon niveau', 'Mezire nivo mwen') });
  await registerLocalExam(paper);
  return { examId: paper.exam_id, level };
}

/**
 * "Mesurer mon niveau": `done` (null until taken on this phone), `busy`,
 * `start(open)`. The take flow writes the done flag on submit.
 */
export function useDiagnostic() {
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const [done, setDone] = useState<DiagnosticDone | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(diagnosticDoneKey(uid)).then((raw) => setDone(raw ? JSON.parse(raw) : null)).catch(() => setDone(null));
  }, [uid]);
  const start = useCallback(async (open: OpenPaper) => {
    if (busy) return false;
    setBusy(true);
    try {
      const built = await prepareDiagnostic();
      if (!built) return false;
      open(built.examId, built.level);
      return true;
    } finally {
      setBusy(false);
    }
  }, [busy]);
  return { done, busy, start };
}

/** Busy flag + runner for the one-tap builders above (prevents double taps). */
export function usePracticeRunner() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (build: () => Promise<string | null>, open: (examId: string) => void) => {
    if (busy) return false;
    setBusy(true);
    try {
      const id = await build();
      if (!id) return false;
      open(id);
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy]);
  return { busy, run };
}
