import { canRetry, teachPhase, answersForGrading, lessonForChapter, lessonLinkLabel, practiceSubmitBlocked } from '../teachLoop';

const mcq = (n: number, extra: any = {}) => ({ type: 'multiple_choice', question: 'Q ?', options: Object.fromEntries(Array.from({ length: n }, (_, i) => ['abcd'[i], `o${i}`])), correct: 'a', ...extra });

describe('canRetry: a second try only where it teaches', () => {
  it('a missed choice question with 3+ options', () => {
    expect(canRetry(mcq(4), { status: 'incorrect' })).toBe(true);
    expect(canRetry(mcq(3), { status: 'partial' })).toBe(true);
  });
  it('not after a right answer, nor on giveaways or AI-graded writing', () => {
    expect(canRetry(mcq(4), { status: 'correct' })).toBe(false);
    expect(canRetry(mcq(2), { status: 'incorrect' })).toBe(false);
    expect(canRetry({ type: 'true_false', correct: 'vrai' }, { status: 'incorrect' })).toBe(false);
    expect(canRetry({ type: 'essay' }, { status: 'incorrect' })).toBe(false);
    expect(canRetry({ type: 'short_answer' }, { status: 'incorrect' }, { aiGraded: true })).toBe(false);
    expect(canRetry(mcq(4), null)).toBe(false);
  });
  it('a calculation or a blank (no options) earns a second try', () => {
    expect(canRetry({ type: 'calculation', final_answer: '12' }, { status: 'incorrect' })).toBe(true);
    expect(canRetry({ type: 'fill_blank', correct: 'Newton' }, { status: 'incorrect' })).toBe(true);
  });
});

describe('teachPhase', () => {
  const miss = { status: 'incorrect' };
  it('walks pending → retrying → final', () => {
    expect(teachPhase({ first: null, eligible: true })).toBe('none');
    expect(teachPhase({ first: miss, eligible: true })).toBe('pending');
    expect(teachPhase({ first: miss, eligible: true, retried: true })).toBe('retrying');
    expect(teachPhase({ first: miss, eligible: true, retried: true, second: { status: 'correct' } })).toBe('final');
  });
  it('"Voir la réponse" and ineligible misses go straight to final', () => {
    expect(teachPhase({ first: miss, eligible: true, revealed: true })).toBe('final');
    expect(teachPhase({ first: miss, eligible: true, retried: true, revealed: true })).toBe('final');
    expect(teachPhase({ first: miss, eligible: false })).toBe('final');
    expect(teachPhase({ first: { status: 'correct' }, eligible: false })).toBe('final');
  });
});

describe('answersForGrading: only the first try counts', () => {
  it('puts the first answer back wherever a second replaced it', () => {
    expect(answersForGrading({ 0: 'b', 1: 'c', 2: 'a' }, { 1: 'd' })).toEqual({ 0: 'b', 1: 'd', 2: 'a' });
    expect(answersForGrading({ 0: 'b' }, {})).toEqual({ 0: 'b' });
  });
});

describe('lessonForChapter', () => {
  const courses = [{
    id: 'phys-nsiv', name: 'Physique NS4', code: 'PHYS-NSIV', level: 'NSIV',
    modules: [
      { title: 'Mécanique', lessons: [{ id: 'l1', type: 'video', duration: 6.4, unit_no: 1 }] },
      { title: 'Électricité', lessons: [{ id: 'l2', type: 'quiz', duration: 30, unit_no: 2 }] },
    ],
  }];
  it('maps the shared chapter id to its course module and first lesson, with real minutes only', () => {
    expect(lessonForChapter('PHYS-NSIV:1', courses)).toEqual({ courseId: 'phys-nsiv', courseName: 'Physique NS4', lessonId: 'l1', minutes: 6 });
    // A quiz's time limit is not the lesson's length.
    expect(lessonForChapter('PHYS-NSIV:2', courses)).toEqual({ courseId: 'phys-nsiv', courseName: 'Physique NS4', lessonId: 'l2', minutes: null });
  });
  it('null when the chapter has no course', () => {
    expect(lessonForChapter('CHEM-NSI:4', courses)).toBeNull();
    expect(lessonForChapter('', courses)).toBeNull();
    expect(lessonForChapter('PHYS-NSIV:1', null)).toBeNull();
  });
  it('labels', () => {
    expect(lessonLinkLabel(6)).toBe('Revoir la leçon · 6 min');
    expect(lessonLinkLabel(null)).toBe('Revoir la leçon');
    expect(lessonLinkLabel(4, true)).toBe('Revize leson an · 4 min');
  });
});

describe('practiceSubmitBlocked: a practice set with no answer is not submitted', () => {
  it('blocks practice sets with 0 answered, never real papers', () => {
    expect(practiceSubmitBlocked({ practice: true, answered: 0 })).toBe(true);
    expect(practiceSubmitBlocked({ practice: true, answered: 1 })).toBe(false);
    expect(practiceSubmitBlocked({ practice: false, answered: 0 })).toBe(false);
  });
});
