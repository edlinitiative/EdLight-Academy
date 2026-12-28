const mockRecordReviewOutcome = jest.fn();
jest.mock('../../contexts/store', () => ({ __esModule: true, default: { getState: () => ({ recordReviewOutcome: mockRecordReviewOutcome }) } }));
const mockLogAnswerEvent = jest.fn();
jest.mock('../answerEventsService', () => ({ logAnswerEvent: (...a: any[]) => mockLogAnswerEvent(...a) }));
const mockRecordSkillAnswers = jest.fn();
jest.mock('../skillStore', () => ({ recordSkillAnswers: (...a: any[]) => mockRecordSkillAnswers(...a) }));

import { recordExamOutcomes, examOutcomeRows, outcomeOfStatus, examSkillContext } from '../examOutcomes';
import { loadQuestionChapters } from '../../data/questionChapters';
import { questionIdFromStem } from '../adaptiveEngine';

const mc = (text: string, extra: any = {}) => ({ type: 'multiple_choice', question: text, options: { a: '1', b: '2' }, correct: 'a', number: '1', ...extra });

beforeEach(() => { jest.clearAllMocks(); loadQuestionChapters({ chapters: {} }); });

describe('examOutcomes', () => {
  const questions = [
    mc('Question autonome numéro un du bac.'),
    mc('Question avec figure du bac.', { has_figure: true }),
    mc('Question autonome numéro trois du bac.'),
    mc('Question autonome numéro quatre du bac.', { _reviewFor: 'ex:q_old' }),
    { type: 'essay', question: 'Dissertation longue.' },
  ];
  const results = [{ status: 'incorrect' }, { status: 'correct' }, { status: 'partial' }, { status: 'correct' }, { status: 'ungraded' }];

  it('maps grader statuses', () => {
    expect(outcomeOfStatus('scaffold-complete')).toBe(true);
    expect(outcomeOfStatus('partial')).toBe(false);
    expect(outcomeOfStatus('manual')).toBeNull();
    expect(outcomeOfStatus('unanswered')).toBeNull();
  });

  it('contexts per paper kind', () => {
    expect(examSkillContext({}, 'bac-2024')).toBe('exam');
    expect(examSkillContext({ daily: true, custom: true }, 'custom-daily-x')).toBe('daily');
    expect(examSkillContext({ custom: true }, 'custom-abc')).toBe('mock');
    expect(examSkillContext({}, 'custom-diagnostic-abc')).toBe('diagnostic');
    expect(examSkillContext({ practice: 'similar' }, 'x')).toBe('similar');
    expect(examSkillContext({}, 'custom-mistakes-abc')).toBe('review');
  });

  it('records skills, the review pile (standalone only, siblings credit their item) and answer events', () => {
    loadQuestionChapters({ chapters: { 'bac-2024#2': 'PHYS-NSIV:3' } });
    const rows = recordExamOutcomes({ exam: { exam_id: 'bac-2024' }, examId: 'bac-2024', questions, results, subjectAt: () => 'Physique' });
    expect(rows.map((r) => r.index)).toEqual([0, 1, 2, 3]);
    const answers = mockRecordSkillAnswers.mock.calls[0][0];
    expect(answers).toHaveLength(4);
    expect(answers[0]).toMatchObject({ qid: questionIdFromStem(questions[0].question), correct: false, context: 'exam', subject: 'Physique', chapters: [] });
    expect(answers[2].chapters).toEqual(['PHYS-NSIV:3']);
    const reviewIds = mockRecordReviewOutcome.mock.calls.map((c) => c[0]);
    expect(reviewIds).toEqual([`ex:${questionIdFromStem(questions[0].question)}`, `ex:${questionIdFromStem(questions[2].question)}`, 'ex:q_old']);
    expect(mockRecordReviewOutcome.mock.calls[0][2]).toMatchObject({ examId: 'bac-2024', subject: 'Physique' });
    expect(mockLogAnswerEvent).toHaveBeenCalledTimes(4);
  });

  it('only the given indices; custom papers credit the source paper', () => {
    const q = { ...mc('Question copiée dans un paquet.'), _source: { exam_id: 'bac-2019' } };
    const rows = examOutcomeRows({ exam: { custom: true }, examId: 'custom-x', questions: [q, q], results: { 1: { status: 'correct' } }, subjectAt: () => 'Chimie', indices: [1] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ index: 1, sourceExamId: 'bac-2019', correct: true });
  });
});
