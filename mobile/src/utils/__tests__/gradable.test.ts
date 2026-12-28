/**
 * One gradability rule (utils/gradable) and the free-text maths it relies on
 * (shared/examUtils freeTextKeyGradable + the grader's equivalence).
 */
import { isAutoGradable, gradableFirst, WRITTEN_TOP_UP } from '../gradable';
import { freeTextKeyGradable, strictNumberOf, answerKeyCore, gradeSingleQuestion } from '../examUtils';
import { selectSimilar, buildMistakesSet, buildDiagnosticSet, retestPick, type QuestionCandidate } from '../similarQuestions';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mcq = (stem: string, extra: any = {}) => ({ type: 'multiple_choice', question: stem, options: { a: 'oui', b: 'non' }, correct: 'a', ...extra });
const written = (stem: string, extra: any = {}) => ({ type: 'short_answer', question: stem, model_answer: 'Une réponse rédigée.', ...extra });

describe('isAutoGradable', () => {
  it('takes choice questions with a key, numbers and numeric expressions', () => {
    expect(isAutoGradable(mcq('Quelle est la bonne réponse ?'))).toBe(true);
    expect(isAutoGradable({ type: 'calculation', final_answer: '12,5 cm' })).toBe(true);
    expect(isAutoGradable({ type: 'calculation', final_answer: '$\\frac{11}{32}$' })).toBe(true);
    expect(isAutoGradable({ type: 'calculation', final_answer: '2√2' })).toBe(true);
    expect(isAutoGradable({ type: 'calculation', final_answer: 'I = 2 A' })).toBe(true);
    expect(isAutoGradable({ type: 'fill_blank', correct: 'Port-au-Prince' })).toBe(true);
    expect(isAutoGradable({ type: 'fill_blank', correct: '$\\frac{\\pi}{6}$' })).toBe(true);
  });

  it('refuses free-text maths the grader cannot compare', () => {
    for (const key of ['y = 2x - 3', '2x', '1+i', 'S = {3i ; 1+2i}', '$]-\\infty;1[$', 'C3H6', '$C_nH_{2n+2}$', "f'(x) = 4e^(2x)", '(13/3, 2, -2)', 'a = 3 ; b = −2']) {
      expect([key, isAutoGradable({ type: 'calculation', final_answer: key })]).toEqual([key, false]);
      expect([key, isAutoGradable({ type: 'fill_blank', correct: key })]).toEqual([key, false]);
    }
  });

  it('refuses written answers and keyless items', () => {
    expect(isAutoGradable(written('Expliquez.'))).toBe(false);
    expect(isAutoGradable({ type: 'essay', question: 'Disserte.' })).toBe(false);
    expect(isAutoGradable({ type: 'multiple_choice', options: { a: 'x' } })).toBe(false);
    expect(isAutoGradable({ type: 'calculation', final_answer: 'Elle est conservée' })).toBe(false);
  });
});

describe('strictNumberOf / answerKeyCore', () => {
  it('reads only whole numbers, with an optional unit after a space', () => {
    expect(strictNumberOf('12,5')).toBe(12.5);
    expect(strictNumberOf('2500 J')).toBe(2500);
    expect(strictNumberOf('25 °C')).toBe(25);
    expect(strictNumberOf('30%')).toBe(30);
    expect(strictNumberOf('2x+1')).toBeNull();
    expect(strictNumberOf('1/2')).toBeNull();
    expect(strictNumberOf('5x')).toBeNull();
    expect(strictNumberOf('3√2')).toBeNull();
  });
  it('takes the value out of "x = 3" and "Environ …"', () => {
    expect(answerKeyCore('$x = 3$')).toBe('3');
    expect(answerKeyCore('I = 2 A')).toBe('2 A');
    expect(answerKeyCore('Environ 7,4')).toBe('7,4');
    expect(answerKeyCore('≈ 195 m/s')).toBe('195 m/s');
    expect(answerKeyCore('y = 2x - 3')).toBe('2x - 3');
  });
  it('freeTextKeyGradable keeps word answers only when asked', () => {
    expect(freeTextKeyGradable('photosynthèse')).toBe(false);
    expect(freeTextKeyGradable('photosynthèse', { allowText: true })).toBe(true);
  });
});

describe('grader equivalence on free-text maths', () => {
  const grade = (key: string, ans: string, type = 'calculation') =>
    gradeSingleQuestion({ type, correct: key, points: 1 }, ans, null, { subject: 'Mathématiques' }).status;
  const gradeFinal = (key: string, ans: string) =>
    gradeSingleQuestion({ type: 'calculation', final_answer: key, points: 1 }, ans, null, { subject: 'Mathématiques' }).status;

  it.each([
    ['1/2', '0,5'], ['1/2', '0.5'], ['\\frac{1}{2}', '1/2'], ['3√2', '4.2426'], ['3\\sqrt{2}', '3√2'],
    ['2π', '6.2832'], ['2π', '6,28'], ['1/3', '0,33'], ['12,5', '12.5'], ['12.5 cm', '12,5'], ['x = 3', '3'], ['x = 3', 'x=3'],
    ['e^{2}', '7.389'], ['e^2', 'e²'], ['10^{-3}', '0,001'], ['2,5 \\times 10^{3}', '2500'], ['2500 J', '2500'],
    ['ln 2', '0.693'], ['\\ln 2', 'ln2'], ['1+i', '1 + i'],
  ])('key %s accepts %s', (key, ans) => {
    expect(grade(key, ans)).toBe('correct');
    expect(gradeFinal(key, ans)).toBe('correct');
  });

  it.each([
    ['1/2', '1'], ['2x+1', '2'], ['3√2', '3'], ['2π', '2'], ['2i', '2'], ['2x', '2y'], ['5', '5x'], ['5', '50'],
    ['-3', '3'], ['1/3', '0,3'], ['1/3', '0,34'], ['12,5', '13'], ['3', '5, 3'], ['\\ln 2', '2'],
  ])('key %s refuses %s', (key, ans) => {
    expect(grade(key, ans)).toBe('incorrect');
    expect(gradeFinal(key, ans)).toBe('incorrect');
  });
});

describe('gradableFirst', () => {
  const items = [written('W1'), mcq('A1'), written('W2'), mcq('A2'), written('W3')];
  it('puts auto-gradable first and tops up with at most 2 written', () => {
    expect(gradableFirst(items, 5, (q) => q).map((q) => q.question)).toEqual(['A1', 'A2', 'W1', 'W2']);
    expect(gradableFirst(items, 2, (q) => q).map((q) => q.question)).toEqual(['A1', 'A2']);
    expect(gradableFirst(items, 3, (q) => q).map((q) => q.question)).toEqual(['A1', 'A2', 'W1']);
    expect(gradableFirst(items, 5, (q) => q, 0).map((q) => q.question)).toEqual(['A1', 'A2']);
    expect(WRITTEN_TOP_UP).toBe(2);
  });
});

describe('the rule in the selectors', () => {
  const cand = (q: any, i: number, subject = 'Physique'): QuestionCandidate => ({ q: { ...q, question: `${q.question} numéro ${i} assez long` }, examId: `p${i}`, subject, level: 'terminale' });
  const pool = [
    ...[1, 2, 3, 4].map((i) => cand(written('Rédigez la question'), i)),
    cand(mcq('Choisissez la question'), 10),
  ];
  const target = cand(mcq('La question manquée'), 99);

  it('selectSimilar ("3 de plus") serves auto-gradable first, at most 2 written', () => {
    const picks = selectSimilar(target, pool, { n: 4, seed: 's', chaptersOf: () => [] });
    expect(picks).toHaveLength(3);
    expect(isAutoGradable(picks[0].q)).toBe(true);
    expect(picks.filter((c) => !isAutoGradable(c.q))).toHaveLength(2);
  });

  it('buildMistakesSet caps written ones, missed included', () => {
    const missed = [cand(written('Une erreur rédigée'), 50), cand(written('Une autre erreur rédigée'), 51), cand(written('Encore une erreur rédigée'), 52)];
    const set = buildMistakesSet({ missed, pool, perMissed: 2, max: 12, seed: 's', chaptersOf: () => [] });
    expect(set.filter((c) => !isAutoGradable(c.q)).length).toBeLessThanOrEqual(2);
    expect(set.some((c) => isAutoGradable(c.q))).toBe(true);
  });

  it('buildDiagnosticSet never serves a written question', () => {
    const set = buildDiagnosticSet({ pools: { Physique: pool }, subjects: ['Physique'], count: 5, seed: 's', chaptersOf: () => [] });
    expect(set).toHaveLength(1);
    expect(set.every((c) => isAutoGradable(c.q))).toBe(true);
  });
});

describe('retestPick', () => {
  const c = (q: any, i: number, chapter: string | null): QuestionCandidate => ({ q: { ...q, question: `${q.question} ${i} assez long`, ...(chapter ? { chapter } : {}) }, examId: `p${i}`, subject: 'Physique' });
  const target = c(mcq('Missed'), 0, 'PHYS-NSIV:3');
  it('one auto-gradable question of the same chapter, never a written one or another chapter', () => {
    const pool = [c(written('W'), 1, 'PHYS-NSIV:3'), c(mcq('Other chapter'), 2, 'PHYS-NSIV:4'), c(mcq('Same'), 3, 'PHYS-NSIV:3')];
    expect(retestPick(target, pool, { seed: 's' })?.examId).toBe('p3');
    expect(retestPick(target, pool.slice(0, 2), { seed: 's' })).toBeNull();
  });
  it('null for an untagged question', () => {
    expect(retestPick(c(mcq('Untagged'), 9, null), [c(mcq('Same'), 3, 'PHYS-NSIV:3')], { seed: 's' })).toBeNull();
  });
});

