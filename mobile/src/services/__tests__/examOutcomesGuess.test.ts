let mockState: any = { review: {} };
jest.mock('../../contexts/store', () => ({
  __esModule: true,
  default: {
    getState: () => mockState,
    setState: (fn: any) => { mockState = { ...mockState, ...(typeof fn === 'function' ? fn(mockState) : fn) }; },
  },
}));
jest.mock('../answerEventsService', () => ({ logAnswerEvent: jest.fn() }));
const mockMarkSkillGuess = jest.fn();
jest.mock('../skillStore', () => ({ recordSkillAnswers: jest.fn(), markSkillGuess: (...a: any[]) => mockMarkSkillGuess(...a) }));

import { recordGuess } from '../examOutcomes';
import { loadQuestionChapters } from '../../data/questionChapters';
import { questionIdFromStem } from '../adaptiveEngine';
import { nextReviewAt } from '../../utils/review';

const DAY = 24 * 60 * 60 * 1000;
const mc = (text: string, extra: any = {}) => ({ type: 'multiple_choice', question: text, options: { a: '1', b: '2', c: '3' }, correct: 'a', number: '1', ...extra });

beforeEach(() => { jest.clearAllMocks(); mockState = { review: {} }; loadQuestionChapters({ chapters: {} }); });

describe('recordGuess', () => {
  const questions = [mc('Question autonome du bac numéro un.'), mc('Question avec figure.', { has_figure: true }), mc('Remplaçante.', { _reviewFor: 'ex:q_old' })];
  const base = { exam: { exam_id: 'bac-2024' }, examId: 'bac-2024', questions, subjectAt: () => 'Physique' };

  it('re-weights the skill answer and brings the question back tomorrow', () => {
    const now = new Date(2026, 11, 28, 10).getTime();
    const row = recordGuess({ ...base, index: 0, now });
    const qid = questionIdFromStem('Question autonome du bac numéro un.');
    expect(row?.qid).toBe(qid);
    expect(mockMarkSkillGuess).toHaveBeenCalledWith({ qid, chapters: [], subject: 'Physique' });
    const e = mockState.review[`ex:${qid}`];
    expect(nextReviewAt(e)).toBe(now + DAY);
    expect(e).toMatchObject({ examId: 'bac-2024', subject: 'Physique' });
  });

  it('a question that cannot stand alone: skill only; a stand-in answers for its item', () => {
    recordGuess({ ...base, index: 1 });
    expect(mockMarkSkillGuess).toHaveBeenCalledTimes(1);
    expect(Object.keys(mockState.review)).toHaveLength(0);
    recordGuess({ ...base, index: 2 });
    expect(Object.keys(mockState.review)).toEqual(['ex:q_old']);
  });

  it('unknown index: nothing, never throws', () => {
    expect(recordGuess({ ...base, index: 9 })).toBeNull();
    expect(mockMarkSkillGuess).not.toHaveBeenCalled();
  });
});
