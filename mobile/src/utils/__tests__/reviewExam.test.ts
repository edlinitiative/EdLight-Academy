import {
  applyReviewOutcome, dueQuestionIds, dueExamQuestionIds, dueReviewCount, examReviewId, isExamReviewId,
  mergeReviewEntry, toReviewWire, type ReviewMap,
} from '../review';

const T0 = 1_800_000_000_000;

describe('past-exam mistakes in the review pile', () => {
  const ex = examReviewId('q_abc');
  const map: ReviewMap = {
    [ex]: applyReviewOutcome(undefined, false, T0, { examId: 'bac-2024', subject: 'Physique', chapterId: 'PHYS-NSIV:3' })!,
    bank1: applyReviewOutcome(undefined, false, T0 + 1, { subjectCode: 'CHEM-NSI', unitNo: 2 })!,
  };

  it('ids and metadata', () => {
    expect(ex).toBe('ex:q_abc');
    expect(isExamReviewId(ex)).toBe(true);
    expect(examReviewId('')).toBe('');
    expect(map[ex]).toMatchObject({ examId: 'bac-2024', subject: 'Physique', chapterId: 'PHYS-NSIV:3', missedAt: T0 });
  });

  it('quiz-bank surfaces only see bank ids; exam ids have their own list; the count covers both', () => {
    expect(dueQuestionIds(map, T0 + 10)).toEqual(['bank1']);
    expect(dueExamQuestionIds(map, T0 + 10)).toEqual([ex]);
    expect(dueReviewCount(map, T0 + 10)).toBe(2);
  });

  it('exam metadata survives merge and the wire', () => {
    const m = mergeReviewEntry(map[ex], { missedAt: T0 - 5 });
    expect(m).toMatchObject({ examId: 'bac-2024', subject: 'Physique', chapterId: 'PHYS-NSIV:3', missedAt: T0 });
    expect(toReviewWire({ [ex]: m })[ex]).toMatchObject({ examId: 'bac-2024', chapterId: 'PHYS-NSIV:3' });
  });

  it('climbs the same ladder', () => {
    const right = applyReviewOutcome(map[ex], true, T0 + 100)!;
    expect(right.step).toBe(1);
    expect(dueExamQuestionIds({ [ex]: right }, T0 + 200)).toEqual([]);
  });
});
