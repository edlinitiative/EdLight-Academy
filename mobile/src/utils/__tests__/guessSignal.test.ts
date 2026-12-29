import {
  applySkillAnswer, markGuess, markGuessInMap, masteryMet, mergeSkillRecord, sameSkills, toSkillsWire,
  EWMA_ALPHA, READINESS_ALPHA, GUESS_WEIGHT, type SkillRecord, type SkillContext,
} from '../skills';
import { canMarkGuess, GUESS_MIN_OPTIONS } from '../teachLoop';
import { applyGuessReview, nextReviewAt, reviewStep, isDue, mergeReviewEntry } from '../review';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 11, 20, 10).getTime();
const play = (answers: Array<[string, boolean, number, SkillContext?]>): SkillRecord | undefined => {
  let rec: SkillRecord | undefined;
  for (const [q, c, t, ctx] of answers) rec = applySkillAnswer(rec, { qid: q, correct: c, at: t, context: ctx ?? 'daily' }, { chapterId: 'MATH:1' });
  return rec;
};

describe('canMarkGuess', () => {
  const mcq4 = { type: 'multiple_choice', options: { a: '1', b: '2', c: '3', d: '4' } };
  it('a right first try on a 3+ option choice question', () => {
    expect(GUESS_MIN_OPTIONS).toBe(3);
    expect(canMarkGuess({ q: mcq4, first: { status: 'correct' } })).toBe(true);
    expect(canMarkGuess({ q: { type: 'qcm', choices: ['a', 'b', 'c'] }, first: { status: 'correct' } })).toBe(true);
    expect(canMarkGuess({ q: { type: 'mcq', options: ['x', 'y', 'z'] }, first: { status: 'correct' } })).toBe(true);
  });
  it('never on a miss, a second try, once marked, 2 options, true/false or written answers', () => {
    expect(canMarkGuess({ q: mcq4, first: { status: 'incorrect' } })).toBe(false);
    expect(canMarkGuess({ q: mcq4, first: null })).toBe(false);
    expect(canMarkGuess({ q: mcq4, first: { status: 'correct' }, retried: true })).toBe(false);
    expect(canMarkGuess({ q: mcq4, first: { status: 'correct' }, second: { status: 'correct' } })).toBe(false);
    expect(canMarkGuess({ q: mcq4, first: { status: 'correct' }, marked: true })).toBe(false);
    expect(canMarkGuess({ q: { type: 'multiple_choice', options: { a: 'oui', b: 'non' } }, first: { status: 'correct' } })).toBe(false);
    expect(canMarkGuess({ q: { type: 'true_false' }, first: { status: 'correct' } })).toBe(false);
    expect(canMarkGuess({ q: { type: 'short_answer' }, first: { status: 'correct' } })).toBe(false);
  });
});

describe('markGuess (skills)', () => {
  it('re-weights the latest right answer to half and keeps it out of mastery', () => {
    const before = play([['q1', false, T0]]);
    const after = applySkillAnswer(before, { qid: 'q2', correct: true, at: T0 + 1000, context: 'daily' });
    const halfStep = applySkillAnswer(before, { qid: 'q2', correct: true, at: T0 + 1000, context: 'daily', weight: GUESS_WEIGHT });
    const g = markGuess(after, 'q2')!;
    expect(g.ewma).toBeCloseTo(halfStep.ewma, 3);
    expect(g.rd!).toBeCloseTo(halfStep.rd!, 3);
    expect(g.ra).toBe(g.rd);
    expect(g.rn).toBe(halfStep.rn); // a part-weight answer adds no assessment weight
    expect(g.recent[g.recent.length - 1]).toMatchObject({ q: 'q2', c: 1, x: 1, g: 1 });
    expect(g.n).toBe(after.n);
    expect(g.ewma).toBeLessThan(after.ewma);
    expect(g.ewma).toBeGreaterThan(before!.ewma);
  });

  it('drill answers: the drill step is redone at half, never below the anchor', () => {
    const before = play([['q1', true, T0], ['q0', false, T0 + 10]]);
    const after = applySkillAnswer(before, { qid: 'q2', correct: true, at: T0 + 1000, context: 'review' });
    const half = applySkillAnswer(before, { qid: 'q2', correct: true, at: T0 + 1000, context: 'review', weight: GUESS_WEIGHT });
    const g = markGuess(after, 'q2')!;
    expect(g.rd!).toBeCloseTo(half.rd!, 3);
    expect(g.rd!).toBeGreaterThanOrEqual(after.ra ?? 0);
    expect(g.rn).toBe(after.rn);
    expect(READINESS_ALPHA.drill).toBeGreaterThan(0);
    expect(EWMA_ALPHA).toBeGreaterThan(0);
  });

  it('never counts toward Maîtrisé: withdraws the mastery it stamped', () => {
    const answers: Array<[string, boolean, number]> = [];
    for (let i = 0; i < 7; i++) answers.push([`q${i}`, true, T0 + (i < 4 ? 0 : DAY) + i * 1000]);
    const seven = play(answers)!;
    expect(masteryMet(seven)).toBe(false);
    const eight = applySkillAnswer(seven, { qid: 'q7', correct: true, at: T0 + DAY + 9000, context: 'daily' }, { chapterId: 'MATH:1' });
    expect(eight.masteredAt).toBe(T0 + DAY + 9000);
    const g = markGuess(eight, 'q7')!;
    expect(masteryMet(g)).toBe(false);
    expect(g.masteredAt).toBeUndefined();
  });

  it('an older answer keeps its step (flags only); unknown, wrong or repeated: unchanged', () => {
    const rec = play([['q1', true, T0], ['q2', true, T0 + 1000]])!;
    const g = markGuess(rec, 'q1')!;
    expect(g.ewma).toBe(rec.ewma);
    expect(g.recent[0]).toMatchObject({ q: 'q1', x: 1, g: 1 });
    expect(markGuess(rec, 'nope')).toBe(rec);
    const wrong = play([['q1', false, T0]])!;
    expect(markGuess(wrong, 'q1')).toBe(wrong);
    const once = markGuess(rec, 'q2')!;
    expect(markGuess(once, 'q2')).toBe(once);
    expect(markGuess(undefined, 'q1')).toBeUndefined();
  });

  it('over a map: every skill of the answer, same map when nothing applies', () => {
    const map = { 'MATH:1': play([['q1', true, T0]]), 'MATH:2': play([['q1', true, T0]]), 'MATH:3': play([['q9', true, T0]]) };
    const next = markGuessInMap(map, ['MATH:1', 'MATH:2'], 'q1');
    expect(next).not.toBe(map);
    expect(next['MATH:1']!.recent[0].g).toBe(1);
    expect(next['MATH:2']!.recent[0].g).toBe(1);
    expect(next['MATH:3']).toBe(map['MATH:3']);
    expect(markGuessInMap(map, ['MATH:3'], 'q1')).toBe(map);
  });

  it('syncs: the flag survives merge and the wire, and sameSkills sees it', () => {
    const rec = play([['q1', true, T0]])!;
    const g = markGuess(rec, 'q1')!;
    expect(sameSkills({ a: rec }, { a: g })).toBe(false);
    const merged = mergeSkillRecord(rec, g)!;
    expect(merged.recent[0]).toMatchObject({ x: 1, g: 1 });
    expect(toSkillsWire({ a: g }).a.recent[0]).toMatchObject({ x: 1, g: 1 });
  });
});

describe('applyGuessReview', () => {
  const now = T0;
  it('comes back the next day, whatever it was before', () => {
    for (const prev of [undefined, { missedAt: now - 9 * DAY, correctAt: now - 2 * DAY, step: 3 }, { missedAt: now - 40 * DAY, correctAt: now - 30 * DAY }]) {
      const e = applyGuessReview(prev, now, { examId: 'bac-1', chapterId: 'MATH:1' });
      expect(reviewStep(e)).toBe(1);
      expect(nextReviewAt(e)).toBe(now + DAY);
      expect(isDue(e, now + DAY - 1)).toBe(false);
      expect(isDue(e, now + DAY)).toBe(true);
      expect(e.examId).toBe('bac-1');
    }
  });
  it('wins a merge against the older ladder state', () => {
    const remote = { missedAt: now - 9 * DAY, correctAt: now - 2 * DAY, step: 3 };
    const local = applyGuessReview(remote, now);
    expect(nextReviewAt(mergeReviewEntry(local, remote))).toBe(now + DAY);
    expect(nextReviewAt(mergeReviewEntry(remote, local))).toBe(now + DAY);
  });
});
