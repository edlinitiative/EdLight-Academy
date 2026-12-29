import { masteryScope, masteredInScope, masteryLabel, ASSESSABLE_MIN } from '../masteryScope';
import { loadQuestionChapters, resetQuestionChapters, chaptersOfExam, practisableCountsOfExam } from '../../data/questionChapters';
import type { ChapterIndex } from '../skillProgress';

const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 86_400_000;

// ids: 1 PHYS-NSIV:14, 2 math.suites, 3 ECON-NSIV:5, 4 svt.genetique, 5 PHYS-NSIV:1, 6 MATH-NSIV:3
const rep = (ref: number, n: number) => Array.from({ length: n }, () => ref);
beforeAll(() => {
  loadQuestionChapters({
    version: 2,
    ids: ['PHYS-NSIV:14', 'math.suites', 'ECON-NSIV:5', 'svt.genetique', 'PHYS-NSIV:1', 'MATH-NSIV:3'],
    exams: {
      // PHYS-NSIV:14: 10 tagged, 3 flagged → 7 practisable here, +1 on the second paper = 8
      'bac-phys-smp': [...rep(1, 10), 0, ...rep(5, 4)],
      'bac-phys-smp-2': [1, ...rep(5, 3)],
      'bac-math-all': [...rep(2, 9), ...rep(6, 2)],
      'bac-econ-ses': rep(3, 8),
      'bac-svt-svt': rep(4, 12),
      '9e-math': rep(2, 8),
    },
    skip: { 'bac-phys-smp': [0, 1, 2] },
    taxonomy: {},
  });
});
afterAll(() => resetQuestionChapters());

const index = [
  { exam_id: 'bac-phys-smp', level: 'Baccalauréat', subject: 'Physique', tracks: ['SMP'] },
  { exam_id: 'bac-phys-smp-2', level: 'Baccalauréat', subject: 'Physique', tracks: ['SMP'] },
  { exam_id: 'bac-math-all', level: 'Baccalauréat', subject: 'Mathématiques', tracks: ['ALL'] },
  { exam_id: 'bac-econ-ses', level: 'Baccalauréat', subject: 'Économie', tracks: ['SES'] },
  { exam_id: 'bac-svt-svt', level: 'Baccalauréat', subject: 'SVT', tracks: ['SVT'], hidden: true },
  { exam_id: '9e-math', level: '9eme AF', subject: 'Mathématiques' },
];
const chapterIndex: ChapterIndex = {
  'PHYS-NSIV:1': { id: 'PHYS-NSIV:1', title: 'Physique moderne', subject: 'Physique', level: 'NSIV' },
  'MATH-NSIV:3': { id: 'MATH-NSIV:3', title: 'Complexes', subject: 'Mathématiques', level: 'NSIV' },
  'ECON-NSIV:5': { id: 'ECON-NSIV:5', title: 'Croissance', subject: 'Économie', level: 'NSIV' },
  'MATH-NSIII:1': { id: 'MATH-NSIII:1', title: 'Fonctions', subject: 'Mathématiques', level: 'NSIII' },
};

describe('masteryScope (R14: assessable chapters only)', () => {
  it('practisable counts per paper leave flagged questions out', () => {
    expect(practisableCountsOfExam('bac-phys-smp')).toEqual({ 'PHYS-NSIV:14': 7, 'PHYS-NSIV:1': 4 });
    expect(ASSESSABLE_MIN).toBe(8);
  });
  it('SMP: chapters with 8+ practisable questions over the SMP + common papers', () => {
    // PHYS-NSIV:14 = 7 + 1 (kept), PHYS-NSIV:1 = 4 + 3 (out), math.suites 9 (kept), MATH-NSIV:3 2 (out)
    expect(masteryScope('SMP', 'terminale', { index, chapterIndex, courseLevel: 'NSIV' })).toEqual(['PHYS-NSIV:14', 'math.suites']);
  });
  it('a course chapter with too few practisable questions never counts', () => {
    expect(masteryScope('SMP', 'terminale', { index, chapterIndex, courseLevel: 'NSIV' })).not.toContain('MATH-NSIV:3');
  });
  it('SES: no Physique, its own Économie chapter', () => {
    expect(masteryScope('SES', 'terminale', { index, chapterIndex, courseLevel: 'NSIV' })).toEqual(['ECON-NSIV:5', 'math.suites']);
  });
  it('hidden papers do not count', () => {
    expect(masteryScope('SVT', 'terminale', { index, chapterIndex })).toEqual(['math.suites']);
  });
  it('9e: the 9e papers, any filière', () => {
    expect(masteryScope('SMP', '9e', { index, chapterIndex, courseLevel: null })).toEqual(['math.suites']);
  });
  it('the threshold is a parameter', () => {
    expect(masteryScope('SMP', 'terminale', { index, chapterIndex }, 7)).toEqual(['PHYS-NSIV:1', 'PHYS-NSIV:14', 'math.suites']);
  });
  it('no index yet: the class\'s course chapters that are assessable somewhere', () => {
    expect(masteryScope('SMP', 'terminale', { index: null, chapterIndex, courseLevel: 'NSIV' })).toEqual(['ECON-NSIV:5']);
  });
  it('chaptersOfExam: each tagged chapter once, in order', () => {
    expect(chaptersOfExam('bac-phys-smp')).toEqual(['PHYS-NSIV:14', 'PHYS-NSIV:1']);
    expect(chaptersOfExam('nope')).toEqual([]);
  });
});

describe('masteryLabel', () => {
  it('"n en cours" while nothing is mastered and work started', () => {
    expect(masteryLabel({ mastered: 0, total: 21, inProgress: 3 })).toBe('3 en cours');
    expect(masteryLabel({ mastered: 0, total: 21, inProgress: 3 }, true)).toBe('3 an kou');
  });
  it('"N/M" otherwise, honest 0/M before any work', () => {
    expect(masteryLabel({ mastered: 0, total: 21, inProgress: 0 })).toBe('0/21');
    expect(masteryLabel({ mastered: 0, total: 21 })).toBe('0/21');
    expect(masteryLabel({ mastered: 2, total: 21, inProgress: 5 })).toBe('2/21');
  });
});

describe('masteredInScope', () => {
  const mastered = (chapterId: string) => ({
    n: 10, correct: 10, ewma: 0.95, firstAt: NOW - 5 * DAY, lastAt: NOW - DAY, chapterId, masteredAt: NOW - DAY,
    recent: Array.from({ length: 10 }, (_, i) => ({ q: `${chapterId}-${i}`, c: 1 as const, m: 1 as const, t: NOW - (5 - (i % 5)) * DAY })),
  });
  it('counts Maîtrisé chapters inside the scope only', () => {
    const skills: any = { 'math.suites': mastered('math.suites'), 'ECON-NSIV:5': mastered('ECON-NSIV:5'), 'subj:Physique': mastered('subj:Physique') };
    const scope = ['MATH-NSIV:3', 'PHYS-NSIV:14', 'math.suites'];
    expect(masteredInScope(skills, scope, NOW)).toEqual({ mastered: 1, inProgress: 0, total: 3 });
    expect(masteredInScope({}, new Set(scope), NOW)).toEqual({ mastered: 0, inProgress: 0, total: 3 });
  });
  it('counts chapters worked but not mastered as in progress (inside the scope only)', () => {
    const worked = (chapterId: string) => ({ n: 2, correct: 1, ewma: 0.5, firstAt: NOW - DAY, lastAt: NOW - DAY, chapterId, recent: [] });
    const skills: any = { 'PHYS-NSIV:14': worked('PHYS-NSIV:14'), 'ECON-NSIV:5': worked('ECON-NSIV:5'), 'math.suites': mastered('math.suites') };
    expect(masteredInScope(skills, ['PHYS-NSIV:14', 'math.suites'], NOW)).toEqual({ mastered: 1, inProgress: 1, total: 2 });
  });
});
