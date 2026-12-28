/**
 * "Au Bac par matière": practisable Bac questions per subject, minus the
 * subjects a course of the class already covers.
 */
import { loadQuestionChapters, resetQuestionChapters, practisableIndicesOfExam } from '../../../data/questionChapters';
import { bacSubjectCounts, uncoveredBacSubjects, subjectCovered, trackBacSubjects } from '../auBacSubjects';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

describe('practisableIndicesOfExam', () => {
  afterEach(() => resetQuestionChapters());
  it('keeps tagged indices that are not flagged in skip', () => {
    loadQuestionChapters({ version: 2, ids: ['a', 'b'], exams: { p1: [1, 0, 2, 1], p2: [2] }, skip: { p1: [3] } });
    expect(practisableIndicesOfExam('p1')).toEqual([0, 2]);
    expect(practisableIndicesOfExam('p2')).toEqual([0]);
    expect(practisableIndicesOfExam('nope')).toEqual([]);
  });
});

describe('subject rows', () => {
  const indices: Record<string, number[]> = { a: [0, 1, 2], b: [0, 1, 2, 3], c: [0, 1, 2, 3, 4, 5], d: [0], e: [] };
  const papers = [
    { examId: 'a', subject: 'Philosophie' },
    { examId: 'b', subject: 'Philosophie' },
    { examId: 'c', subject: 'Histoire-Géo' },
    { examId: 'd', subject: 'Kreyòl' },
    { examId: 'e', subject: 'Espagnol' },
  ];
  const counts = bacSubjectCounts(papers, (id) => indices[id] ?? []);

  it('sums practisable questions per subject and drops empty ones', () => {
    expect(counts).toEqual({ Philosophie: 7, 'Histoire-Géo': 6, Kreyòl: 1 });
  });

  it('treats a course subject as covering the longer exam name', () => {
    expect(subjectCovered('Histoire-Géo', ['Histoire'])).toBe(true);
    expect(subjectCovered('Économie', ['Economie'])).toBe(true);
    expect(subjectCovered('Philosophie', ['Mathématiques', 'Physique'])).toBe(false);
  });

  it('lists uncovered subjects with at least BAC_MIN questions, most first', () => {
    expect(uncoveredBacSubjects(counts, [])).toEqual([
      { subject: 'Philosophie', count: 7 },
      { subject: 'Histoire-Géo', count: 6 },
    ]);
    expect(uncoveredBacSubjects(counts, ['Histoire'])).toEqual([{ subject: 'Philosophie', count: 7 }]);
    expect(uncoveredBacSubjects({}, [])).toEqual([]);
  });

  it('lists every subject with BAC_MIN questions, heaviest coefficient first (R12)', () => {
    const c = { Philosophie: 7, 'Histoire-Géo': 6, Mathématiques: 6, Kreyòl: 1 };
    expect(trackBacSubjects(c, { Mathématiques: 5, Philosophie: 2, 'Histoire-Géo': 2 }).map((r) => r.subject))
      .toEqual(['Mathématiques', 'Philosophie', 'Histoire-Géo']);
    // No filière: most questions first.
    expect(trackBacSubjects(c).map((r) => r.subject)).toEqual(['Philosophie', 'Histoire-Géo', 'Mathématiques']);
  });
});
