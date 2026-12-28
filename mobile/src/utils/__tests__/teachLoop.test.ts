import { canRetry, teachPhase, answersForGrading, lessonForChapter, lessonLinkLabel, practiceSubmitBlocked, practiceSubmitPrompt, bestLessonFor, contentWords, retestAllowed, insertAfterInPaper, shiftIndexed, shiftIndices, reaskAllowed, reaskInsertAfter, reaskCounts, REASK_GAP, plannedProgress, plannedTrack, isPlannedQuestion, chapterMatchesUnit, titleStems } from '../teachLoop';
import { loadQuestionChapters, resetQuestionChapters, chapterInfo } from '../../data/questionChapters';
import { flattenQuestions } from '../examUtils';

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
  // No taxonomy: these fixture ids are plain course chapters (the title guard
  // is covered below with the bundled tags).
  beforeAll(() => loadQuestionChapters({}));
  afterAll(() => resetQuestionChapters());
  const courses = [{
    id: 'phys-nsiv', name: 'Physique NS4', code: 'PHYS-NSIV', level: 'NSIV',
    modules: [
      { title: 'Mécanique', lessons: [{ id: 'l1', type: 'video', duration: 6.4, unit_no: 1 }] },
      { title: 'Électricité', lessons: [{ id: 'l2', type: 'quiz', duration: 30, unit_no: 2 }] },
    ],
  }];
  it('maps the shared chapter id to its course module and first lesson, with real minutes only', () => {
    expect(lessonForChapter('PHYS-NSIV:1', courses)).toEqual({ courseId: 'phys-nsiv', courseName: 'Physique NS4', lessonId: 'l1', minutes: 6, videoUrl: null, thumbnail: null });
    // A quiz's time limit is not the lesson's length.
    expect(lessonForChapter('PHYS-NSIV:2', courses)).toEqual({ courseId: 'phys-nsiv', courseName: 'Physique NS4', lessonId: 'l2', minutes: null, videoUrl: null, thumbnail: null });
  });
  it('null when the chapter has no course', () => {
    expect(lessonForChapter('CHEM-NSI:4', courses)).toBeNull();
    expect(lessonForChapter('', courses)).toBeNull();
    expect(lessonForChapter('PHYS-NSIV:1', null)).toBeNull();
  });
  it('null for a coming-soon course and for another class: never a wrong lesson (R20, NS IV Physique / Chimie)', () => {
    const soon = courses.map((c) => ({ ...c, comingSoon: true }));
    expect(lessonForChapter('PHYS-NSIV:1', soon)).toBeNull();
    // An NS III Physique course does not stand in for an NS IV chapter.
    const ns3 = courses.map((c) => ({ ...c, id: 'phys-nsiii', code: 'PHYS-NSIII', level: 'NSIII' }));
    expect(lessonForChapter('PHYS-NSIV:1', ns3)).toBeNull();
    expect(lessonForChapter('CHEM-NSIV:4', ns3)).toBeNull();
  });
  it('labels', () => {
    expect(lessonLinkLabel(6)).toBe('Revoir la leçon  /  6 min');
    expect(lessonLinkLabel(null)).toBe('Revoir la leçon');
    expect(lessonLinkLabel(4, true)).toBe('Revize leson an  /  4 min');
  });
});

describe('practiceSubmitBlocked: a practice set with no answer is not submitted', () => {
  it('blocks practice sets with 0 answered, never real papers', () => {
    expect(practiceSubmitBlocked({ practice: true, answered: 0 })).toBe(true);
    expect(practiceSubmitBlocked({ practice: true, answered: 1 })).toBe(false);
    expect(practiceSubmitBlocked({ practice: false, answered: 0 })).toBe(false);
  });
});

describe('the lesson the question is tagged to', () => {
  beforeAll(() => loadQuestionChapters({}));
  afterAll(() => resetQuestionChapters());
  const lessons = [
    { id: 'a', title: 'Introduction aux circuits', objectives: 'Vocabulaire', type: 'video', duration: 4, videoUrl: 'https://youtu.be/a' },
    { id: 'b', title: 'Le condensateur', objectives: 'Charge et décharge d’un condensateur, constante de temps', type: 'video', duration: 9, videoUrl: 'https://youtu.be/b', thumbnail: 't.jpg' },
    { id: 'c', title: 'La bobine', objectives: 'Inductance, auto-induction', type: 'video', duration: 7 },
  ];
  const courses = [{ id: 'phys-nsiv', name: 'Physique NS4', code: 'PHYS-NSIV', level: 'NSIV', modules: [{ title: 'Électricité', lessons }] }];

  it('picks the lesson whose title / objectives share the most words with the question', () => {
    expect(bestLessonFor(lessons, 'Calculer la constante de temps du condensateur de charge')?.id).toBe('b');
    expect(bestLessonFor(lessons, "Donner l'inductance de la bobine")?.id).toBe('c');
  });
  it('falls back to the first lesson when nothing matches, and skips lessons with no id', () => {
    expect(bestLessonFor(lessons, 'Quelle est la capitale ?')?.id).toBe('a');
    expect(bestLessonFor([{ title: 'x' }, { id: 'z', title: 'y' }], 'rien')?.id).toBe('z');
    expect(bestLessonFor([], 'x')).toBeNull();
  });
  it('lessonForChapter with the question returns the matched lesson and what the sheet plays', () => {
    expect(lessonForChapter('PHYS-NSIV:1', courses, { question: 'Le condensateur se charge : constante de temps ?' })).toEqual({
      courseId: 'phys-nsiv', courseName: 'Physique NS4', lessonId: 'b', minutes: 9, title: 'Le condensateur',
      videoUrl: 'https://youtu.be/b', thumbnail: 't.jpg', objectives: 'Charge et décharge d’un condensateur, constante de temps',
    });
    expect(lessonForChapter('PHYS-NSIV:1', courses)?.lessonId).toBe('a');
  });
  it('contentWords drops accents, short words and filler', () => {
    expect([...contentWords('Calculer les Énergies du système')]).toEqual(['energie', 'systeme']);
  });
});

describe('the re-test after the lesson', () => {
  const paper = {
    exam_id: 'custom-similar-x', custom: true, total_points: 3,
    sections: [
      { section_title: 'Physique', questions: [{ question: 'q0', points: 1, number: 1 }, { question: 'q1', points: 1, number: 2 }] },
      { section_title: 'Chimie', questions: [{ question: 'q2', points: 1, number: 1 }] },
    ],
  };
  it('only in a practice paper, for a missed question that is not itself a re-test, once', () => {
    const q = { question: 'q1' };
    expect(retestAllowed({ paper, question: q, status: 'incorrect' })).toBe(true);
    expect(retestAllowed({ paper, question: q, status: 'partial' })).toBe(true);
    expect(retestAllowed({ paper, question: q, status: 'correct' })).toBe(false);
    expect(retestAllowed({ paper: { ...paper, custom: undefined }, question: q, status: 'incorrect' })).toBe(false);
    expect(retestAllowed({ paper, question: { ...q, _retestFor: 'k' }, status: 'incorrect' })).toBe(false);
    expect(retestAllowed({ paper, question: q, status: 'incorrect', done: new Set(['q1']) })).toBe(false);
  });
  it('inserts right after the missed question, in its section, renumbered', () => {
    const next = insertAfterInPaper(paper, 0, { question: 'R', points: 2 });
    expect(flattenQuestions(next).map((q: any) => q.question)).toEqual(['q0', 'R', 'q1', 'q2']);
    expect(next.sections[0].questions.map((q: any) => q.number)).toEqual([1, 2, 3]);
    expect(next.total_points).toBe(5);
    expect(paper.sections[0].questions).toHaveLength(2);
    const last = insertAfterInPaper(paper, 2, { question: 'R', points: 1 });
    expect(flattenQuestions(last).map((q: any) => q.question)).toEqual(['q0', 'q1', 'q2', 'R']);
    expect(insertAfterInPaper(paper, 9, { question: 'R' })).toBe(paper);
  });
  it('moves every per-question record after it up one place', () => {
    expect(shiftIndexed({ 0: 'a', 1: 'b', 2: 'c' }, 1)).toEqual({ 0: 'a', 2: 'b', 3: 'c' });
    expect(shiftIndices(new Set([0, 1, 4]), 1)).toEqual([0, 2, 5]);
  });
});

describe('practiceSubmitPrompt (in-screen, no native alert)', () => {
  it('nothing answered: Quitter, nothing to grade', () => {
    expect(practiceSubmitPrompt({ answered: 0, total: 10 })).toMatchObject({ kind: 'empty', primary: 'Quitter', secondary: 'Reprendre' });
  });
  it('some left: "Rendre ma copie quand même ?" in tu', () => {
    expect(practiceSubmitPrompt({ answered: 7, total: 10 })).toEqual({ kind: 'unanswered', line: '3 questions sans réponse. Rendre ma copie quand même ?', primary: 'Rendre ma copie', secondary: 'Continuer' });
    expect(practiceSubmitPrompt({ answered: 9, total: 10 })?.line).toBe('1 question sans réponse. Rendre ma copie quand même ?');
    expect(practiceSubmitPrompt({ answered: 9, total: 10, isCreole: true })?.line).toBe('1 kesyon san repons. Remèt kopi mwen kanmèm ?');
  });
  it('all answered: submit at once', () => {
    expect(practiceSubmitPrompt({ answered: 10, total: 10 })).toBeNull();
  });
});


describe('same-session re-ask', () => {
  const paper = { custom: true };
  const q = { _qid: 'e1#3', question: 'Q' };
  it('only a first-try miss in an app-built paper, once per question', () => {
    expect(reaskAllowed({ paper, question: q, status: 'incorrect' })).toBe(true);
    expect(reaskAllowed({ paper, question: q, status: 'partial' })).toBe(true);
    expect(reaskAllowed({ paper, question: q, status: 'correct' })).toBe(false);
    expect(reaskAllowed({ paper: {}, question: q, status: 'incorrect' })).toBe(false);
    expect(reaskAllowed({ paper, question: q, status: 'incorrect', done: new Set(['e1#3']) })).toBe(false);
    expect(reaskAllowed({ paper, question: { ...q, _reaskFor: 'x' }, status: 'incorrect' })).toBe(false);
    expect(reaskAllowed({ paper, question: { ...q, _retestFor: 'x' }, status: 'incorrect' })).toBe(false);
  });
  it('goes REASK_GAP questions on, clamped to the end, never behind the screen', () => {
    expect(REASK_GAP).toBe(3);
    expect(reaskInsertAfter({ missedAt: 1, current: 1, total: 10 })).toBe(4); // served at index 5: three questions between
    expect(reaskInsertAfter({ missedAt: 8, current: 8, total: 10 })).toBe(9); // last question
    expect(reaskInsertAfter({ missedAt: 1, current: 6, total: 10 })).toBe(6); // the student already moved on
  });
  it('a re-ask counts toward mastery only without a hint', () => {
    expect(reaskCounts({ _reaskFor: 'k' }, 0)).toBe(true);
    expect(reaskCounts({ _reaskFor: 'k' }, 1)).toBe(false);
    expect(reaskCounts({}, 2)).toBe(true);
  });
});

describe('plannedProgress (R20: re-asks keep the total)', () => {
  const qs = [{}, {}, {}, { _reaskFor: 'k' }, {}, { _retestFor: 'k2' }];
  it('N is the planned length; an inserted question keeps the previous number', () => {
    expect(plannedProgress(qs, 0)).toEqual({ n: 1, total: 4 });
    expect(plannedProgress(qs, 2)).toEqual({ n: 3, total: 4 });
    expect(plannedProgress(qs, 3)).toEqual({ n: 3, total: 4 });
    expect(plannedProgress(qs, 4)).toEqual({ n: 4, total: 4 });
    expect(plannedProgress(qs, 5)).toEqual({ n: 4, total: 4 });
  });
  it('a plain set counts as before', () => {
    expect(plannedProgress([{}, {}], 1)).toEqual({ n: 2, total: 2 });
    expect(plannedProgress([], 0)).toEqual({ n: 1, total: 0 });
  });
});

describe('isPlannedQuestion (the question sheet skips inserted ones)', () => {
  it('re-asks and re-tests are not planned', () => {
    expect(isPlannedQuestion({})).toBe(true);
    expect(isPlannedQuestion({ _reaskFor: 'k' })).toBe(false);
    expect(isPlannedQuestion({ _retestFor: 'k' })).toBe(false);
    expect(isPlannedQuestion(undefined)).toBe(true);
  });
});

describe('Revoir la leçon only opens a unit on the tag\'s topic (chapterMatchesUnit)', () => {
  // Real tags (bundled questionChapters.json) against the course unit their id
  // lands on in the live catalogue (Dec 2026).
  beforeAll(() => resetQuestionChapters());
  const tag = (id: string) => chapterInfo(id)?.title;

  it('matches when the titles share a word (accents, plurals, acronyms)', () => {
    expect(chapterMatchesUnit('MATH-NSIV:1', tag('MATH-NSIV:1'), 'Les Nombres Complexes')).toBe(true);
    expect(chapterMatchesUnit('MATH-NSIV:3', tag('MATH-NSIV:3'), 'Continuité et Dérivées')).toBe(true);
    expect(chapterMatchesUnit('ECON-NSIV:2', tag('ECON-NSIV:2'), 'Le Produit Intérieur Brut (PIB)')).toBe(true);
    expect(chapterMatchesUnit('ECON-NSII:8', tag('ECON-NSII:8'), 'Économie Rurale et Internationale')).toBe(true);
    expect(chapterMatchesUnit('ECON-NSII:5', tag('ECON-NSII:5'), 'Politiques Budgétaire et Fiscale')).toBe(true);
  });
  it('a hand-checked pair matches only against the unit it was checked with', () => {
    expect(chapterMatchesUnit('ECON-NSIV:1', tag('ECON-NSIV:1'), 'Le Mercantilisme')).toBe(true);
    expect(chapterMatchesUnit('ECON-NSIV:1', tag('ECON-NSIV:1'), 'Le Produit Intérieur Brut (PIB)')).toBe(false);
  });
  it('fails for a unit on another topic', () => {
    expect(chapterMatchesUnit('CHEM-NSI:1', tag('CHEM-NSI:1'), 'Grandeurs et Mesures')).toBe(false);
    expect(chapterMatchesUnit('MATH-NSI:2', tag('MATH-NSI:2'), 'Applications et Vecteurs')).toBe(true); // checked pair
    expect(chapterMatchesUnit('MATH-NSII:3', tag('MATH-NSII:3'), 'Droites et Angles')).toBe(true); // checked pair
    expect(chapterMatchesUnit('MATH-NSII:3', tag('MATH-NSII:3'), 'Équations et Inéquations')).toBe(false);
    expect(chapterMatchesUnit('MATH-NSIII:2', tag('MATH-NSIII:2'), 'Inéquations et Bijection')).toBe(false);
  });
  it('subject words alone are not a match; no tag title means a course chapter (matches)', () => {
    expect(chapterMatchesUnit('X:1', 'Courants de pensée économique', 'La Croissance Économique')).toBe(false);
    expect(chapterMatchesUnit('X:1', undefined, 'Mécanique')).toBe(true);
    expect(chapterMatchesUnit('X:1', 'Optique', '')).toBe(false);
    expect([...titleStems('Réactions chimiques et stœchiométrie')]).toEqual(['reacti', 'stoech']);
  });
  it('lessonForChapter hides the link on a mismatch and keeps it on a match', () => {
    const lesson = (id: string) => ({ id, type: 'video', duration: 5, unit_no: 0 });
    const math2 = [{
      id: 'math-ns2', name: 'Mathématiques NS2', code: 'MATH-NSII', level: 'NSII',
      modules: [
        { title: 'Équations et Inéquations', lessons: [{ ...lesson('eq'), unit_no: 1 }] },
        { title: 'Étude des Fonctions', lessons: [{ ...lesson('fn'), unit_no: 2 }] },
        { title: 'Droites et Angles', lessons: [{ ...lesson('dr'), unit_no: 3 }] },
      ],
    }];
    expect(lessonForChapter('MATH-NSII:3', math2)?.lessonId).toBe('dr'); // checked pair
    expect(lessonForChapter('MATH-NSII:1', math2)?.lessonId).toBe('eq');
    // An off-topic unit at the tag's number stays hidden.
    const math2b = [{ ...math2[0], modules: math2[0].modules.map((m: any, i: number) => (i === 2 ? { ...m, title: 'Statistiques' } : m)) }];
    expect(lessonForChapter('MATH-NSII:3', math2b)).toBeNull();
  });
});

describe('plannedTrack (R22: the track has the counter\'s N)', () => {
  const key = (q: any) => String(q?._qid ?? '');
  const qs = [{ _qid: 'a' }, { _qid: 'b' }, { _qid: 'c' }, { _qid: 'r', _reaskFor: 'a' }, { _qid: 'd' }];
  it('one segment per planned question, re-asks add none', () => {
    const t = plannedTrack(qs, ['w', 'c', '', '', ''], 2, key);
    expect(t.marks).toEqual(['w', 'c', '', '']);
    expect(t.current).toBe(2);
  });
  it('a solved re-ask turns its original green', () => {
    expect(plannedTrack(qs, ['w', 'c', 'c', 'c', ''], 4, key).marks).toEqual(['c', 'c', 'c', '']);
    expect(plannedTrack(qs, ['w', 'c', 'c', 'w', ''], 4, key).marks).toEqual(['w', 'c', 'c', '']);
  });
  it('on a re-ask, the open segment is its original; after it, the next planned one', () => {
    expect(plannedTrack(qs, ['w', 'c', 'c', '', ''], 3, key).current).toBe(0);
    expect(plannedTrack(qs, ['w', 'c', 'c', 'c', ''], 4, key).current).toBe(3);
  });
  it('a re-test after the lesson counts the same way', () => {
    const r = [{ _qid: 'a' }, { _qid: 'x', _retestFor: 'a' }, { _qid: 'b' }];
    expect(plannedTrack(r, ['w', 'c', ''], 1, key)).toEqual({ marks: ['c', ''], current: 0 });
  });
});

describe('plannedTrack (R24): partly right, and a chain of inserted questions', () => {
  const key = (q: any) => String(q?._qid ?? '');
  it('a partly right original turns green when its re-ask is solved', () => {
    const qs = [{ _qid: 'a' }, { _qid: 'b' }, { _qid: 'r', _reaskFor: 'a' }];
    expect(plannedTrack(qs, ['p', 'c', 'c'], 2, key).marks).toEqual(['c', 'c']);
    expect(plannedTrack(qs, ['p', 'c', 'w'], 2, key).marks).toEqual(['p', 'c']);
  });
  it('a re-test of a re-ask traces back to the original\'s segment', () => {
    const qs = [{ _qid: 'a' }, { _qid: 'b' }, { _qid: 'r', _reaskFor: 'a' }, { _qid: 't', _retestFor: 'r' }, { _qid: 'c' }];
    const t = plannedTrack(qs, ['w', 'c', 'w', 'c', ''], 3, key);
    expect(t.marks).toEqual(['c', 'c', '']);
    expect(t.current).toBe(0);
    // Unsolved: stays red; the next planned question is the open one after it.
    expect(plannedTrack(qs, ['w', 'c', 'w', 'w', ''], 4, key)).toEqual({ marks: ['w', 'c', ''], current: 2 });
  });
  it('a broken or looping chain changes nothing', () => {
    const qs = [{ _qid: 'a' }, { _qid: 'x', _reaskFor: 'y' }, { _qid: 'y', _reaskFor: 'x' }];
    expect(plannedTrack(qs, ['w', 'c', 'c'], 1, key)).toEqual({ marks: ['w'], current: 0 });
  });
});

describe('R26: plannedScore counts answered planned questions only', () => {
  const { plannedScore } = require('../teachLoop');
  it('a re-ask is not an extra question; a skip is not wrong', () => {
    const questions = [{}, {}, { _reaskFor: 'k' }, {}, {}];
    const statuses = ['correct', 'incorrect', 'correct', null, 'correct'];
    expect(plannedScore({ questions, statuses, answered: new Set([0, 1, 2, 4]) })).toEqual({ correct: 2, answered: 3, size: 4 });
  });
});
