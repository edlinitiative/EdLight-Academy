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

  it('lists every subject with BAC_MIN questions, coefficient then name (R18)', () => {
    const c = { Philosophie: 7, 'Histoire-Géo': 6, Mathématiques: 6, Kreyòl: 1 };
    // Equal coefficients read by name, never by question count.
    expect(trackBacSubjects(c, { Mathématiques: 5, Philosophie: 2, 'Histoire-Géo': 2 }).map((r) => r.subject))
      .toEqual(['Mathématiques', 'Histoire-Géo', 'Philosophie']);
    // No filière: alphabetical.
    expect(trackBacSubjects(c).map((r) => r.subject)).toEqual(['Histoire-Géo', 'Mathématiques', 'Philosophie']);
  });
});

describe('spreadAcrossChapters (R14 decision 9: a first Au Bac set with no readiness)', () => {
  const { spreadAcrossChapters } = require('../auBacSubjects');
  const mcq = (id: string, ch: string | null) => ({ id, ch, q: { type: 'multiple_choice', question: id, options: { a: '1', b: '2' }, correct: 'a' } });
  const written = (id: string, ch: string) => ({ id, ch, q: { type: 'short_answer', question: id } });
  const ids = (xs: any[]) => xs.map((x) => x.id);
  const chOf = (x: any) => x.ch;
  const qOf = (x: any) => x.q;

  it('one question per chapter in turn, chapters in first-seen order', () => {
    const items = [mcq('a1', 'A'), mcq('a2', 'A'), mcq('a3', 'A'), mcq('a4', 'A'), mcq('b1', 'B'), mcq('c1', 'C'), mcq('c2', 'C'), mcq('b2', 'B')];
    expect(ids(spreadAcrossChapters(items, 6, chOf, qOf))).toEqual(['a1', 'b1', 'c1', 'a2', 'b2', 'c2']);
  });
  it('10 questions over 4 chapters: no chapter more than 3, every chapter in', () => {
    const items = ['A', 'B', 'C', 'D'].flatMap((c) => Array.from({ length: 6 }, (_, i) => mcq(`${c}${i}`, c)));
    const out = spreadAcrossChapters(items, 10, chOf, qOf);
    expect(out).toHaveLength(10);
    const per: Record<string, number> = {};
    out.forEach((x: any) => { per[x.ch] = (per[x.ch] ?? 0) + 1; });
    expect(Object.keys(per).sort()).toEqual(['A', 'B', 'C', 'D']);
    expect(Math.max(...Object.values(per))).toBeLessThanOrEqual(3);
  });
  it('untagged questions are one group; written ones only top up (at most 2)', () => {
    const items = [mcq('u1', null), mcq('u2', null), written('w1', 'A'), written('w2', 'A'), written('w3', 'B'), mcq('a1', 'A')];
    expect(ids(spreadAcrossChapters(items, 3, chOf, qOf))).toEqual(['u1', 'a1', 'u2']);
    expect(ids(spreadAcrossChapters(items, 10, chOf, qOf))).toEqual(['u1', 'a1', 'u2', 'w1', 'w2']);
  });
});
