/**
 * "Au Bac" counts: a chapter's tagged questions, Bac papers only.
 */
import { loadQuestionChapters, resetQuestionChapters, questionRefsOfChapter } from '../../../data/questionChapters';
import { bacCountOf } from '../auBac';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const FILE = {
  version: 2,
  ids: ['PHYS-NSIV:14', 'MATH-NSIV:4', 'phys.optique'],
  exams: {
    bac1: [1, 1, 0, 2, 3],
    bac2: [0, 1],
    nine: [1, 1, 1],
  },
};

describe('questionRefsOfChapter', () => {
  afterEach(() => resetQuestionChapters());

  it('lists each paper with the flat indices tagged to the chapter', () => {
    loadQuestionChapters(FILE);
    expect(questionRefsOfChapter('PHYS-NSIV:14')).toEqual([
      { examId: 'bac1', indices: [0, 1] },
      { examId: 'bac2', indices: [1] },
      { examId: 'nine', indices: [0, 1, 2] },
    ]);
    expect(questionRefsOfChapter('MATH-NSIV:4')).toEqual([{ examId: 'bac1', indices: [3] }]);
    expect(questionRefsOfChapter('CHEM-NSIV:1')).toEqual([]);
    expect(questionRefsOfChapter('')).toEqual([]);
  });

  it('is rebuilt when another file is installed', () => {
    loadQuestionChapters(FILE);
    expect(questionRefsOfChapter('PHYS-NSIV:14')).toHaveLength(3);
    loadQuestionChapters({ version: 2, ids: ['PHYS-NSIV:14'], exams: { x: [1] } });
    expect(questionRefsOfChapter('PHYS-NSIV:14')).toEqual([{ examId: 'x', indices: [0] }]);
  });
});

describe('bacCountOf', () => {
  afterEach(() => resetQuestionChapters());

  it('counts only questions in Bac papers', () => {
    loadQuestionChapters(FILE);
    const bac = new Map([['bac1', { examId: 'bac1', subject: 'Physique' }], ['bac2', { examId: 'bac2', subject: 'Physique' }]]);
    expect(bacCountOf('PHYS-NSIV:14', bac)).toBe(3);
    expect(bacCountOf('MATH-NSIV:4', bac)).toBe(1);
    expect(bacCountOf('PHYS-NSIV:14', new Map())).toBe(0);
  });

  it('the bundled tags give course chapters real Bac counts', () => {
    resetQuestionChapters();
    const all = questionRefsOfChapter('PHYS-NSIV:14');
    expect(all.reduce((n, r) => n + r.indices.length, 0)).toBeGreaterThan(100);
  });
});

describe('bacCountOf with practice flags', () => {
  afterEach(() => resetQuestionChapters());

  it('counts only the questions a set can serve (standalone and auto-gradable)', () => {
    loadQuestionChapters({ ...FILE, skip: { bac1: [1], bac2: [1] } });
    const bac = new Map([['bac1', { examId: 'bac1', subject: 'Physique' }], ['bac2', { examId: 'bac2', subject: 'Physique' }]]);
    // bac1 #0 counts, bac1 #1 and bac2 #1 are flagged.
    expect(bacCountOf('PHYS-NSIV:14', bac)).toBe(1);
    expect(bacCountOf('MATH-NSIV:4', bac)).toBe(1);
  });
});

