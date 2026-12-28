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
import { recordSkillAnswers, type GradedAnswer } from './skillStore';
import { chaptersOfQuestion } from '../data/questionChapters';
import { examReviewId } from '../utils/review';
import { isStandaloneQuestion } from '../utils/customExam';
import { practiceKindOf } from '../utils/similarQuestions';
import { isDailyExamId } from '../utils/dailyPractice';
import type { SkillContext } from '../utils/skills';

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
