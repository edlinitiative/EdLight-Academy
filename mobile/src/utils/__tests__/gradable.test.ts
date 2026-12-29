/**
 * One gradability rule (utils/gradable) and the free-text maths it relies on
 * (shared/examUtils freeTextKeyGradable + the grader's equivalence).
 */
import { isAutoGradable, gradableFirst, WRITTEN_TOP_UP, promptUnanswerable, questionVoided, choiceKeyInOptions, cannotBeAnsweredRight, withoutUnanswerable, remapIndexed, remapPosition } from '../gradable';
import { freeTextKeyGradable, strictNumberOf, answerKeyCore, gradeSingleQuestion } from '../examUtils';
import { selectSimilar, buildMistakesSet, buildDiagnosticSet, retestPick, chapterSet, type QuestionCandidate } from '../similarQuestions';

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

describe('promptUnanswerable (R20)', () => {
  const famille = "Soit l'expérience consistant à établir la composition d'une famille selon le sexe des trois enfants qu'elle comprend. La probabilité de l'événement « l'aîné est une fille ou la famille n'a que des enfants de même sexe est ...............";
  it('refuses a prompt the extraction cut (a « or ( never closed)', () => {
    expect(promptUnanswerable(famille)).toBe(true);
    expect(isAutoGradable({ type: 'fill_blank', question: famille, correct: '$5/8$' })).toBe(false);
    expect(promptUnanswerable('Calculer la dérivée (on rappelle que f est définie sur')).toBe(true);
  });
  it('keeps a probability to complete (the grader takes "62,5 %", R20)', () => {
    const q = 'On lance deux dés. La probabilité d\'obtenir une somme égale à 8 est.........';
    expect(promptUnanswerable(q)).toBe(false);
    expect(isAutoGradable({ type: 'fill_blank', question: q, correct: '5/36' })).toBe(true);
  });
  it('keeps answerable prompts', () => {
    expect(promptUnanswerable('Complétez : La Joconde est une peinture de')).toBe(false);
    expect(promptUnanswerable('La raison de la suite est égale à ......')).toBe(false);
    expect(promptUnanswerable('Calculer $f(2)$ si $f(x) = (x+1)^2$.')).toBe(false);
    expect(promptUnanswerable('Le mot « science » vient du latin (scientia). Il signifie ……')).toBe(false);
    expect(promptUnanswerable('a) Calculer 2 + 3. b) En déduire 2 × 5.')).toBe(false);
    expect(isAutoGradable({ type: 'calculation', question: 'La probabilité de A est', final_answer: '3' })).toBe(true);
  });
});

describe('chapterSet (R20: a chapter set holds only its chapter)', () => {
  const cand = (id: string, chapter: string | null, extra: any = {}): QuestionCandidate => ({
    q: { type: 'multiple_choice', question: `Question ${id}`, options: { a: '1', b: '2' }, correct: 'a', ...(chapter ? { chapter } : {}), ...extra },
    examId: `ex${id}`, subject: 'Mathématiques', index: 0,
  });
  const pool = [
    cand('c1', 'MATH-NSIV:1'), cand('p1', 'MATH-NSIV:4'), cand('c2', 'MATH-NSIV:1'), cand('p2', 'MATH-NSIV:4'),
    cand('c3', 'MATH-NSIV:1'), cand('u1', null), cand('c4', 'MATH-NSIV:1'),
  ];
  it('only questions of the chapter, even when that makes the set short', () => {
    const set = chapterSet(pool, 'MATH-NSIV:1', 10, { seed: 's' });
    expect(set).toHaveLength(4);
    expect(set.every((c) => c.q.chapter === 'MATH-NSIV:1')).toBe(true);
    expect(chapterSet(pool, 'MATH-NSIV:1', 2, { seed: 's' })).toHaveLength(2);
  });
  it('no duplicates, auto-gradable first, written ones only to top up', () => {
    const dup = [...pool, cand('c1', 'MATH-NSIV:1')];
    const keys = chapterSet(dup, 'MATH-NSIV:1', 10, { seed: 's' }).map((c) => c.q.question);
    expect(new Set(keys).size).toBe(keys.length);
    const written = cand('w1', 'MATH-NSIV:1', { type: 'short_answer', options: null, correct: null, model_answer: 'x' });
    const set = chapterSet([written, ...pool], 'MATH-NSIV:1', 10, { seed: 's' });
    expect(set[set.length - 1].q.question).toBe('Question w1');
  });
  it('the subject only when the chapter has no tagged question', () => {
    expect(chapterSet(pool, 'MATH-NSIV:9', 3, { seed: 's' })).toHaveLength(3);
    expect(chapterSet(pool, undefined, 10, { seed: 's' })).toHaveLength(7);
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


describe('questions that cannot be answered right (R22)', () => {
  const mc = (correct: string, options: any = { a: '1', b: '2', c: '3', d: '4' }) => ({ type: 'multiple_choice', question: 'Q ?', options, correct });
  it('a choice key must be one of the options', () => {
    expect(choiceKeyInOptions(mc('b'))).toBe(true);
    expect(choiceKeyInOptions(mc('B'))).toBe(true);
    expect(choiceKeyInOptions(mc('e'))).toBe(false);
    expect(choiceKeyInOptions(mc('b,d'))).toBe(false);
    expect(choiceKeyInOptions(mc('c', ['x', 'y', 'z']))).toBe(true);
    expect(choiceKeyInOptions(mc('d', ['x', 'y', 'z']))).toBe(false);
    expect(isAutoGradable(mc('e'))).toBe(false);
    expect(isAutoGradable(mc('a'))).toBe(true);
  });
  it('a voided question is never auto-gradable', () => {
    const neutral = { ...mc('a'), explanation: "Aucune des propositions ne convient : l'énoncé est erroné et la question est neutralisée." };
    expect(questionVoided(neutral)).toBe(true);
    expect(questionVoided({ ...mc('a'), question: 'Question annulée' })).toBe(true);
    expect(questionVoided({ type: 'calculation', question: 'x ?', correct: '2', explanation: 'Pas de bonne réponse parmi les choix.' })).toBe(true);
    expect(isAutoGradable(neutral)).toBe(false);
    expect(questionVoided(mc('a'))).toBe(false);
    expect(questionVoided({ type: 'fill_blank', question: 'Elle peut être neutralisée par l’ajout de toute solution ____.', correct: 'basique' })).toBe(false);
  });
  it('never served, not even as a written top-up', () => {
    const voidedWritten = { type: 'short_answer', question: 'Explique.', explanation: 'question neutralisée' };
    const okWritten = { type: 'short_answer', question: 'Explique.' };
    expect(cannotBeAnsweredRight(voidedWritten)).toBe(true);
    expect(cannotBeAnsweredRight(mc('e'))).toBe(true);
    const set = gradableFirst([mc('e'), voidedWritten, okWritten, mc('a')], 5, (q) => q);
    expect(set).toEqual([mc('a'), okWritten]);
  });
});

describe('withoutUnanswerable (R24): the take screen drops what cannot be answered right', () => {
  const ok = (n: number) => ({ type: 'multiple_choice', question: `Q${n} ?`, options: { a: '1', b: '2' }, correct: 'a' });
  const voided = { type: 'multiple_choice', question: 'Q ?', options: { a: '1', b: '2' }, correct: 'a', explanation: "L'énoncé est erroné et la question est neutralisée." };
  const keyMissing = { type: 'multiple_choice', question: 'Q ?', options: { a: '1', b: '2' }, correct: 'd' };
  it('drops voided and key-not-in-options questions, and empty sections', () => {
    const paper = { custom: true, sections: [{ questions: [voided, ok(1)] }, { questions: [keyMissing] }, { questions: [ok(2)] }] };
    const { paper: out, keep } = withoutUnanswerable(paper);
    expect(keep).toEqual([1, 3]);
    expect(out.sections).toHaveLength(2);
    expect(out.sections.flatMap((s: any) => s.questions)).toEqual([ok(1), ok(2)]);
    expect(out.custom).toBe(true);
  });
  it('leaves a clean paper (and one with nothing answerable) as it is', () => {
    const clean = { sections: [{ questions: [ok(1)] }] };
    expect(withoutUnanswerable(clean)).toEqual({ paper: clean, keep: null });
    const bad = { sections: [{ questions: [voided] }] };
    expect(withoutUnanswerable(bad).paper).toBe(bad);
    expect(withoutUnanswerable(null).keep).toBeNull();
  });
  it('re-keys a draft to the new indices', () => {
    expect(remapIndexed({ 0: 'x', 1: 'b', 3: 'd' }, [1, 3])).toEqual({ 0: 'b', 1: 'd' });
    expect(remapIndexed(null, [0])).toEqual({});
    expect(remapPosition(0, [1, 3])).toBe(0);
    expect(remapPosition(2, [1, 3])).toBe(1);
    expect(remapPosition(5, [1, 3])).toBe(1);
  });
});
