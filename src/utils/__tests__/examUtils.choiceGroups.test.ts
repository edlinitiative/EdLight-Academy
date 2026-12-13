import { gradeExam } from '../examUtils';

const mcq = (correct: string, extra: Record<string, unknown> = {}) => ({
  type: 'multiple_choice', question: 'Q', options: { a: 'A', b: 'B' }, correct, points: 10, ...extra,
});

describe('gradeExam — "au choix" groups', () => {
  const questions = [
    mcq('a'),                                                       // compulsory
    mcq('a', { choice_group: 'P', choice_option: '1' }),            // Problème I
    mcq('b', { choice_group: 'P', choice_option: '1' }),
    mcq('a', { choice_group: 'P', choice_option: '2' }),            // Problème II
    mcq('b', { choice_group: 'P', choice_option: '2' }),
  ];

  it('scores only the chosen alternative', () => {
    const { summary, results } = gradeExam(questions, { 0: 'a', 3: 'a', 4: 'b' });
    expect(summary.totalPoints).toBe(30);
    expect(summary.earnedPoints).toBe(30);
    expect(summary.percentage).toBe(100);
    expect(summary.unanswered).toBe(0);
    expect(results[1].status).toBe('not_chosen');
    expect(results[2].status).toBe('not_chosen');
  });

  it('keeps the better alternative when both were attempted', () => {
    const { summary } = gradeExam(questions, { 0: 'a', 1: 'a', 2: 'a', 3: 'a', 4: 'b' });
    expect(summary.totalPoints).toBe(30);
    expect(summary.earnedPoints).toBe(30);
  });

  it('counts one alternative as blank when none was attempted', () => {
    const { summary } = gradeExam(questions, { 0: 'a' });
    expect(summary.totalPoints).toBe(30);
    expect(summary.unanswered).toBe(2);
  });

  it('leaves papers without groups unchanged', () => {
    const plain = [mcq('a'), mcq('b')];
    expect(gradeExam(plain, { 0: 'a' }).summary.totalPoints).toBe(20);
  });
});

describe('gradeExam — "choose k of n" groups', () => {
  const ex = (opt: string, correct = 'a') => mcq(correct, { choice_group: 'B', choice_option: opt, choice_pick: 2 });
  const questions = [ex('1'), ex('2'), ex('3')];

  it('keeps the two best of three exercises', () => {
    const { summary, results } = gradeExam(questions, { 0: 'a', 1: 'b', 2: 'a' });
    expect(summary.totalPoints).toBe(20);
    expect(summary.earnedPoints).toBe(20);
    expect(results[1].status).toBe('not_chosen');
  });
});
