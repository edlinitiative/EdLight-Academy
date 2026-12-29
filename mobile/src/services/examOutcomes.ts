/**
 * What a graded past-exam answer teaches the app (ExamTake, all modes).
 *
 * Every auto-graded question of a paper (real, daily, custom, diagnostic,
 * mistakes / similar sets) now does the three things a quiz answer already
 * did:
 *
 *   1. skill record   (services/skillStore): its chapters, else its subject
 *   2. review pile    (utils/review, id `ex:<stem hash>`): a miss enters the
 *                     spaced ladder, a right answer climbs it. Only questions
 *                     that stand on their own outside their paper, since the
 *                     pile rebuilds them one by one. A sibling standing in for
 *                     a missed item (`_reviewFor`) answers for that item.
 *   3. answerEvents   (crowd difficulty), keyed by the French stem
 *
 * Written answers waiting for the AI grader, manual and unanswered items are
 * skipped: nothing was learned about them yet.
 */
import useStore from '../contexts/store';
import { logAnswerEvent } from './answerEventsService';
import { questionIdFromStem } from './adaptiveEngine';
import { recordSkillAnswers, markSkillGuess, type GradedAnswer } from './skillStore';
import { chaptersOfQuestion } from '../data/questionChapters';
import { examReviewId, applyGuessReview, pruneReview } from '../utils/review';
import { isStandaloneQuestion } from '../utils/customExam';
import { practiceKindOf } from '../utils/similarQuestions';
import { isDailyExamId } from '../utils/dailyPractice';
import { SKIP_WEIGHT, type SkillContext } from '../utils/skills';

/** right / wrong / not graded (null) for a grader status. */
export function outcomeOfStatus(status: unknown): boolean | null {
  switch (status) {
    case 'correct':
    case 'scaffold-complete':
      return true;
    case 'incorrect':
    case 'partial':
      return false;
    default:
      return null;
  }
}

/** The skill context of a paper. */
export function examSkillContext(exam: any, examId: string): SkillContext {
  const kind = exam?.practice ?? practiceKindOf(examId);
  if (exam?.diagnostic || kind === 'diagnostic') return 'diagnostic';
  if (kind === 'similar') return 'similar';
  if (kind === 'mistakes' || kind === 'review') return 'review';
  if (exam?.daily || isDailyExamId(examId)) return 'daily';
  if (exam?.custom) return 'mock';
  return 'exam';
}

export type ExamOutcomeInput = {
  exam: any;
  examId: string;
  /** Flattened questions (flattenQuestions order). */
  questions: any[];
  /** Grader results by flat index ({ status }). */
  results: Array<{ status?: string } | null | undefined> | Record<number, { status?: string } | null | undefined>;
  /** Display subject of question i (section subject on mixed papers). */
  subjectAt: (i: number) => string;
  /** Only these indices (immediate mode records one answer at a time). */
  indices?: number[];
};

export type ExamOutcomeRow = {
  index: number;
  qid: string;
  correct: boolean;
  subject: string;
  chapters: string[];
  sourceExamId: string;
  standalone: boolean;
  reviewFor?: string;
};

/** The gradeable rows of a paper, pure (exported for tests). */
export function examOutcomeRows(input: ExamOutcomeInput): ExamOutcomeRow[] {
  const { exam, examId, questions, results, subjectAt } = input;
  const idx = input.indices ?? questions.map((_, i) => i);
  const rows: ExamOutcomeRow[] = [];
  for (const i of idx) {
    const q = questions[i];
    const r = (results as any)?.[i];
    const correct = outcomeOfStatus(r?.status);
    if (!q || correct == null) continue;
    const stem = String(q.question ?? '');
    const qid = String(q._qid || questionIdFromStem(stem));
    if (!qid) continue;
    const sourceExamId = String(q?._source?.exam_id ?? exam?.exam_id ?? examId);
    rows.push({
      index: i,
      qid,
      correct,
      subject: subjectAt(i) || '',
      chapters: chaptersOfQuestion(q, { examId: sourceExamId, index: q?._source?.exam_id ? undefined : i }),
      sourceExamId,
      standalone: isStandaloneQuestion(q),
      reviewFor: q?._reviewFor ? String(q._reviewFor) : undefined,
    });
  }
  return rows;
}

/** Record the graded answers of a paper (see header). Never throws. */
export function recordExamOutcomes(input: ExamOutcomeInput): ExamOutcomeRow[] {
  let rows: ExamOutcomeRow[] = [];
  try {
    rows = examOutcomeRows(input);
    if (!rows.length) return rows;
    const context = examSkillContext(input.exam, input.examId);
    recordSkillAnswers(rows.map<GradedAnswer>((r) => ({
      qid: r.qid, correct: r.correct, context, chapters: r.chapters, subject: r.subject || undefined,
    })));
    const { recordReviewOutcome } = useStore.getState() as any;
    for (const r of rows) {
      const meta = { examId: r.sourceExamId, subject: r.subject || undefined, chapterId: r.chapters[0] };
      if (r.reviewFor) recordReviewOutcome?.(r.reviewFor, r.correct, meta);
      else if (r.standalone) recordReviewOutcome?.(examReviewId(r.qid), r.correct, meta);
      const stem = String(input.questions[r.index]?.question ?? '');
      if (stem) logAnswerEvent(stem, r.correct);
    }
  } catch (e) {
    console.warn('[ExamOutcomes] record failed:', e);
  }
  return rows;
}

/**
 * "Passer" on question `index` (practice sets and "Résultat immédiat"): a
 * low-weight miss for its skill (SKIP_WEIGHT) and, when it stands on its own,
 * a place in the review pile, so a skipped question comes back like a missed
 * one. Not an answer: no crowd event. Returns the row, or null when the
 * question can't be identified. Never throws.
 */
export function skippedQuestionRow(input: Omit<ExamOutcomeInput, 'results' | 'indices'> & { index: number }): ExamOutcomeRow | null {
  const { index } = input;
  const results: Record<number, { status: string }> = { [index]: { status: 'incorrect' } };
  return examOutcomeRows({ ...input, results, indices: [index] })[0] ?? null;
}

export function recordSkippedQuestion(input: Omit<ExamOutcomeInput, 'results' | 'indices'> & { index: number }): ExamOutcomeRow | null {
  try {
    const row = skippedQuestionRow(input);
    if (!row) return null;
    const context = examSkillContext(input.exam, input.examId);
    recordSkillAnswers([{ qid: row.qid, correct: false, context, chapters: row.chapters, subject: row.subject || undefined, weight: SKIP_WEIGHT, skip: true }]);
    const { recordReviewOutcome } = useStore.getState() as any;
    const meta = { examId: row.sourceExamId, subject: row.subject || undefined, chapterId: row.chapters[0] };
    if (row.reviewFor) recordReviewOutcome?.(row.reviewFor, false, meta);
    else if (row.standalone) recordReviewOutcome?.(examReviewId(row.qid), false, meta);
    return row;
  } catch (e) {
    console.warn('[ExamOutcomes] skip record failed:', e);
    return null;
  }
}

/**
 * "C'était au hasard" on question `index`, already recorded as right: the
 * skill answer is re-weighted (GUESS_WEIGHT) and kept out of mastery
 * (utils/skills markGuess), and the question comes back tomorrow
 * (applyGuessReview) when the review pile can rebuild it (it stands on its
 * own, or stands in for a missed item). The crowd event stays: the answer
 * was right. Returns the row, or null. Never throws.
 */
export function recordGuess(input: Omit<ExamOutcomeInput, 'results' | 'indices'> & { index: number; now?: number }): ExamOutcomeRow | null {
  try {
    const { index } = input;
    const row = examOutcomeRows({ ...input, results: { [index]: { status: 'correct' } }, indices: [index] })[0];
    if (!row) return null;
    markSkillGuess({ qid: row.qid, chapters: row.chapters, subject: row.subject || undefined });
    const id = row.reviewFor ?? (row.standalone ? examReviewId(row.qid) : '');
    if (id) {
      const now = input.now ?? Date.now();
      const meta = { examId: row.sourceExamId, subject: row.subject || undefined, chapterId: row.chapters[0] };
      useStore.setState((s: any) => ({ review: pruneReview({ ...(s.review ?? {}), [id]: applyGuessReview(s.review?.[id], now, meta) }, now) }) as any);
    }
    return row;
  } catch (e) {
    console.warn('[ExamOutcomes] guess record failed:', e);
    return null;
  }
}

/** At most this many skipped questions of one set are recorded (skill + review pile). */
export const SKIP_RECORD_CAP = 3;

/**
 * Which "Passer" taps of a set are worth recording, decided at submission:
 * none when the student answered nothing (an abandoned set says nothing
 * about the chapters: 10 skips must not read "Nombres complexes 13 %" or put
 * 10 questions in Révision), else the first SKIP_RECORD_CAP skipped questions
 * that were not answered after all.
 */
export function skipsToRecord(skipped: number[], answered: Set<number> | number[], cap: number = SKIP_RECORD_CAP): number[] {
  const done = answered instanceof Set ? answered : new Set(answered);
  if (done.size === 0) return [];
  const out: number[] = [];
  for (const i of skipped) {
    if (out.length >= cap) break;
    if (!done.has(i) && !out.includes(i)) out.push(i);
  }
  return out;
}
