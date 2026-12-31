import fs from 'fs';
import path from 'path';
import {
  gradeTask, isRealEssay, pairAnswer, parseReorderAnswer, reorderAnswer, taskKeyText, taskOf,
  type PairTask, type ReorderTask,
} from '../../../../shared/question/task';
import { frenchMath, quantityLabel, splitEnumerations } from '../../../../shared/question/layout';
import { lostItsStatement, sharedStemOf } from '../../../../shared/question/sharedStem';
import { gradeSingleQuestion, gradeExam } from '../../../../shared/examUtils';
import { gradeExamPendingEssays } from '../../../../shared/essayRegrade';
import { dropSlot, moveItem, slotShift } from '../dragOrder';
import { isStandaloneQuestion } from '../customExam';
import { withSectionContext, contextOf } from '../questionContext';

const N = '\u202F';

const paragraph = {
  type: 'essay',
  points: 10,
  correct: null,
  question: 'a. Reorder the following sentences to form a coherent paragraph.\n*   In addition, digital tools help.\n*   Technology has changed how people learn.\n*   However, not everyone benefits.',
  answer_parts: [
    { answer: 'Technology has changed how people learn.' },
    { answer: 'In addition, digital tools help.' },
    { answer: 'However, not everyone benefits.' },
  ],
};

describe('reorder', () => {
  const task = taskOf(paragraph) as ReorderTask;

  it('reads the sentences and their order from the key', () => {
    expect(task.kind).toBe('reorder');
    expect(task.items).toHaveLength(3);
    expect(task.order).toEqual([1, 0, 2]);
    expect(task.prompt).not.toContain('digital tools');
  });

  it('marks the order exactly, with part marks, and never sends it to the AI', () => {
    const right = reorderAnswer(task, [1, 0, 2]);
    expect(parseReorderAnswer(task, right)).toEqual([1, 0, 2]);
    expect(gradeSingleQuestion(paragraph, right, null).status).toBe('correct');
    const half = gradeSingleQuestion(paragraph, reorderAnswer(task, [0, 1, 2]), null);
    expect(half.status).toBe('partial');
    expect(half.result.awarded).toBeCloseTo(3.33, 2);
    const graded = gradeExamPendingEssays([paragraph], { 0: reorderAnswer(task, [2, 1, 0]) });
    expect(graded.pending).toEqual([]);
  });

  it('leaves free text to the grader as before', () => {
    expect(gradeTask(paragraph, 'I think technology comes first.')).toBeNull();
  });

  it('builds a sentence from its words, even with a typo on a tile', () => {
    const q = { type: 'fill_blank', points: 1, question: 'Put the following words in the correct order to form correct sentences. To / woud / like / study / you / Spanish?', correct: 'Would you like to study Spanish?' };
    const words = taskOf(q) as ReorderTask;
    expect(words.unit).toBe('words');
    expect(words.order).toEqual([1, 4, 2, 0, 3, 5]);
    expect(gradeSingleQuestion(q, reorderAnswer(words, words.order!), null).status).toBe('correct');
    expect(gradeSingleQuestion(q, 'you woud', null).status).toBe('incorrect');
  });

  it('never invents an order', () => {
    const task2 = taskOf({ type: 'essay', question: 'Reorder the sentences:\n- One is here.\n- Two is here.\n- Three is here.' }) as ReorderTask;
    expect(task2.order).toBeNull();
    expect(gradeTask({ type: 'essay', question: 'Reorder the sentences:\n- One is here.\n- Two is here.\n- Three is here.' }, reorderAnswer(task2, [0, 1, 2]))).toBeNull();
  });

  it('drag arithmetic', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(dropSlot([60, 60, 60], 0, 20)).toBe(0);
    expect(dropSlot([60, 60, 60], 0, 40)).toBe(1);
    expect(dropSlot([60, 60, 60], 2, -200)).toBe(0);
    expect([0, 1, 2].map((p) => slotShift(p, 0, 2))).toEqual([0, -1, -1]);
    expect([0, 1, 2].map((p) => slotShift(p, 2, 0))).toEqual([1, 1, 0]);
  });
});

describe('pairs, Vrai / Faux, printed choices', () => {
  it('links two columns written out in words', () => {
    const q = {
      type: 'matching', points: 4, question: 'Associe chaque commune (colonne A) à sa culture (colonne B). Gros-Morne ; Desdunes',
      answer_parts: [{ label: 'Gros-Morne', answer: 'Mangue' }, { label: 'Desdunes', answer: 'Riz' }],
    };
    const task = taskOf(q) as PairTask;
    expect(task.kind).toBe('pairs');
    expect(gradeSingleQuestion(q, pairAnswer(task, task.key), null).status).toBe('correct');
    expect(gradeSingleQuestion(q, pairAnswer(task, [task.key[0], null]), null).status).toBe('partial');
  });

  it('does not offer the answers of a recall question as choices', () => {
    expect(taskOf({ type: 'short_answer', question: 'Qui est l’auteur de : Le Prince, Les Misérables ?', answer_parts: [{ label: 'Le Prince', answer: 'Machiavel' }, { label: 'Les Misérables', answer: 'Victor Hugo' }] })).toBeNull();
  });

  it('gives a boolean key two buttons and reads Spanish', () => {
    const q = { type: 'short_answer', points: 1, question: 'Ellos se encuentran en la frutería', correct: 'Falso' };
    expect(taskOf(q)).toMatchObject({ kind: 'bool', labels: ['Verdadero', 'Falso'] });
    expect(gradeSingleQuestion(q, 'Falso', null).status).toBe('correct');
  });

  it('offers the printed choices of a fill-in', () => {
    const q = { type: 'fill_blank', points: 1, question: '1- El chico ______ comer pan hoy. (desea - desee - desear - deseo)', correct: 'desea' };
    expect(taskOf(q)).toMatchObject({ kind: 'choice', options: ['desea', 'desee', 'desear', 'deseo'], answer: 0 });
    expect(taskKeyText(q)).toBe('desea');
    expect(gradeExam([q], { 0: 'desee' }).results[0].status).toBe('incorrect');
  });
});

describe('essays', () => {
  it('keeps the workshop for real essays only', () => {
    expect(isRealEssay({ type: 'essay', question: 'Faut-il renoncer à la vérité ?' }, 'Philosophie')).toBe(true);
    expect(isRealEssay({ type: 'essay', question: 'Write a letter to a friend about your holidays.' }, 'Anglais')).toBe(true);
    expect(isRealEssay({ type: 'essay', question: 'Translate the whole text into French.' }, 'Anglais')).toBe(false);
    expect(isRealEssay({ type: 'essay', question: 'Summarize the text in four sentences.' }, 'Anglais')).toBe(false);
    expect(isRealEssay(paragraph, 'Anglais')).toBe(false);
  });
});

describe('one item per line', () => {
  it('splits lettered and numbered items', () => {
    expect(splitEnumerations('A- Problem-solving situation (10%). B- Choose a OR b (10%).'))
      .toBe('A- Problem-solving situation (10%).\nB- Choose a OR b (10%).');
    expect(splitEnumerations('On demande : a) la masse ; b) le volume.')).toBe('On demande :\na) la masse ;\nb) le volume.');
  });

  it('leaves maths, chemistry, names and references alone', () => {
    for (const s of [
      'Soit $f(a) = a - b$ et $g(b) = b)$.',
      'La liaison C - H et la liaison O - H.',
      'J. B. Dessalines et A. Pétion.',
      'Traiter une (1) des deux (2) questions suivantes.',
      'Utiliser les résultats de a) et b) pour conclure.',
      'Calculer 8 - 12 - 7 puis comparer (cas a) au reste.',
    ]) expect(splitEnumerations(s)).toBe(s);
  });
});

describe('measured values', () => {
  it('sets the decimal comma, an upright unit and a thin space', () => {
    expect(quantityLabel('$2,83 A$')).toBe(`2,83${N}A`);
    expect(quantityLabel('$5.65 A$')).toBe(`5,65${N}A`);
    expect(quantityLabel('82 Ω')).toBe(`82${N}Ω`);
    expect(quantityLabel('$8\\,\\mu F$')).toBe(`8${N}µF`);
  });
  it('keeps algebra as algebra', () => {
    expect(quantityLabel('$2m$')).toBeNull();
    expect(quantityLabel('$2m$', true)).toBe(`2${N}m`);
    expect(quantityLabel('$x = 2$')).toBeNull();
    expect(frenchMath('$f(x, y)$ et $2,5$')).toBe('$f(x, y)$ et $2{,}5$');
  });
});

describe('the shared statement', () => {
  const section = {
    instructions: '',
    questions: [
      { number: '2.a', type: 'multiple_choice', question: '2- On considère un courant $i(t) = 4\\sqrt{2} \\cos(314t)$ dans un circuit.\na) La valeur de l’impédance est :', options: { a: '82 Ω', b: '10 Ω' }, correct: 'a' },
      { number: '2.b', type: 'multiple_choice', question: "L'amplitude du courant est :", options: { a: '$2 A$', b: '$5,65 A$' }, correct: 'b' },
    ],
  };

  it('travels with the sub-question', () => {
    const q = section.questions[1];
    expect(sharedStemOf(q, section)?.stem).toContain('On considère un courant');
    expect(contextOf(withSectionContext(q, section))?.stem).toContain('4\\sqrt{2}');
    expect(isStandaloneQuestion(q, section)).toBe(true);
  });

  it('keeps a question whose statement is gone out of practice', () => {
    const lost = { instructions: '', questions: [{ ...section.questions[0], question: 'a) La valeur de l’impédance est :' }, section.questions[1]] };
    expect(lostItsStatement(lost.questions[1], lost)).toBe(true);
    expect(isStandaloneQuestion(lost.questions[1], lost)).toBe(false);
  });
});

describe('the whole catalogue', () => {
  const file = path.join(__dirname, '../../../../public/exam_catalog.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const exams: any[] = Array.isArray(raw) ? raw : raw.exams;
  const questions = exams.flatMap((e) => (e.sections || []).flatMap((s: any) => s.questions || []));

  it('every keyed task marks its own key as correct', () => {
    const bad: string[] = [];
    for (const q of questions) {
      const key = taskKeyText(q);
      if (!key) continue;
      const g = gradeTask(q, key);
      if (g?.status !== 'correct') bad.push(`${q.number} ${String(q.question).slice(0, 80)} => ${g?.status}`);
    }
    expect(bad).toEqual([]);
  });

  it('splitting only ever turns spaces into line breaks', () => {
    const flat = (s: string) => s.replace(/\s+/g, '');
    const bad = questions.filter((q) => flat(splitEnumerations(q.question || '')) !== flat(q.question || ''));
    expect(bad).toHaveLength(0);
  });
});
