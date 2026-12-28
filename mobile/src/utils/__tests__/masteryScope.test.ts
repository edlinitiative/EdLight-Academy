import { masteryScope, masteredInScope } from '../masteryScope';
import { loadQuestionChapters, resetQuestionChapters, chaptersOfExam } from '../../data/questionChapters';
import type { ChapterIndex } from '../skillProgress';

const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 86_400_000;

beforeAll(() => {
  loadQuestionChapters({
    version: 2,
    ids: ['PHYS-NSIV:14', 'math.suites', 'ECON-NSIV:5', 'svt.genetique'],
    exams: {
      'bac-phys-smp': [1, 1, 0],
      'bac-math-all': [2],
      'bac-econ-ses': [3],
      'bac-svt-svt': [4],
      '9e-math': [2],
    },
    taxonomy: {},
  });
});
afterAll(() => resetQuestionChapters());

const index = [
  { exam_id: 'bac-phys-smp', level: 'Baccalauréat', subject: 'Physique', tracks: ['SMP'] },
  { exam_id: 'bac-math-all', level: 'Baccalauréat', subject: 'Mathématiques', tracks: ['ALL'] },
  { exam_id: 'bac-econ-ses', level: 'Baccalauréat', subject: 'Économie', tracks: ['SES'] },
  { exam_id: 'bac-svt-svt', level: 'Baccalauréat', subject: 'SVT', tracks: ['SVT'], hidden: true },
  { exam_id: '9e-math', level: '9eme AF', subject: 'Mathématiques' },
];
const chapterIndex: ChapterIndex = {
  'PHYS-NSIV:1': { id: 'PHYS-NSIV:1', title: 'Physique moderne', subject: 'Physique', level: 'NSIV' },
  'MATH-NSIV:3': { id: 'MATH-NSIV:3', title: 'Complexes', subject: 'Mathématiques', level: 'NSIV' },
  'ECON-NSIV:1': { id: 'ECON-NSIV:1', title: 'Croissance', subject: 'Économie', level: 'NSIV' },
  'MATH-NSIII:1': { id: 'MATH-NSIII:1', title: 'Fonctions', subject: 'Mathématiques', level: 'NSIII' },
};

describe('masteryScope', () => {
  it('SMP: chapters tagged on SMP + common papers, and the class\'s courses in those subjects', () => {
    expect(masteryScope('SMP', 'terminale', { index, chapterIndex, courseLevel: 'NSIV' }))
      .toEqual(['MATH-NSIV:3', 'PHYS-NSIV:1', 'PHYS-NSIV:14', 'math.suites']);
  });
  it('SES: no Physique, its own Économie chapters', () => {
    expect(masteryScope('SES', 'terminale', { index, chapterIndex, courseLevel: 'NSIV' }))
      .toEqual(['ECON-NSIV:1', 'ECON-NSIV:5', 'MATH-NSIV:3', 'math.suites']);
  });
  it('hidden papers do not count; without a class, tagged chapters only', () => {
    expect(masteryScope('SVT', 'terminale', { index, chapterIndex })).toEqual(['math.suites']);
  });
  it('9e: the 9e papers, any filière', () => {
    expect(masteryScope('SMP', '9e', { index, chapterIndex, courseLevel: null })).toEqual(['math.suites']);
  });
  it('no index yet: the class\'s course chapters (pre-R12 denominator)', () => {
    expect(masteryScope('SMP', 'terminale', { index: null, chapterIndex, courseLevel: 'NSIV' }))
      .toEqual(['ECON-NSIV:1', 'MATH-NSIV:3', 'PHYS-NSIV:1']);
  });
  it('chaptersOfExam: each tagged chapter once, in order', () => {
    expect(chaptersOfExam('bac-phys-smp')).toEqual(['PHYS-NSIV:14']);
    expect(chaptersOfExam('nope')).toEqual([]);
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
    expect(masteredInScope(skills, scope, NOW)).toEqual({ mastered: 1, total: 3 });
    expect(masteredInScope({}, new Set(scope), NOW)).toEqual({ mastered: 0, total: 3 });
  });
});
