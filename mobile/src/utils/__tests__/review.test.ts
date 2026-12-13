import {
  applyReviewOutcome, isDue, isPending, dueQuestionIds, upcomingQuestionIds, soonestReviewAt,
  nextReviewAt, reviewStep, pruneReview, mergeReview, mergeReviewEntry,
  sameReview, toReviewWire, RESOLVED_TTL_MS, REVIEW_INTERVALS_MS, LEARNED_STEP, type ReviewMap,
} from '../review';

const DAY = 24 * 60 * 60 * 1000;

const NOW = 1_700_000_000_000;

describe('applyReviewOutcome', () => {
  it('stamps missedAt on a wrong answer', () => {
    const e = applyReviewOutcome(undefined, false, NOW, { subjectCode: 'MATH', unitNo: 2, lessonId: 'l1' });
    expect(e).toEqual({ missedAt: NOW, subjectCode: 'MATH', unitNo: 2, lessonId: 'l1' });
  });

  it('ignores a correct answer on a never-missed question', () => {
    expect(applyReviewOutcome(undefined, true, NOW)).toBeNull();
  });

  it('a right answer after a miss starts the ladder: not due now, back in a day', () => {
    const missed = applyReviewOutcome(undefined, false, NOW)!;
    const first = applyReviewOutcome(missed, true, NOW + 1000)!;
    expect(first.correctAt).toBe(NOW + 1000);
    expect(first.step).toBe(1);
    expect(isDue(first, NOW + 2000)).toBe(false);
    expect(isPending(first)).toBe(true);
    expect(isDue(first, NOW + 1000 + DAY)).toBe(true);
  });

  it('re-missing a resolved question makes it due again', () => {
    const cycle = applyReviewOutcome(
      applyReviewOutcome(applyReviewOutcome(undefined, false, NOW)!, true, NOW + 1)!,
      false, NOW + 2,
    )!;
    expect(isDue(cycle)).toBe(true);
  });

  it('timestamps never move backwards', () => {
    const e = applyReviewOutcome({ missedAt: NOW }, false, NOW - 5000)!;
    expect(e.missedAt).toBe(NOW);
  });

  it('keeps existing meta over later meta', () => {
    const e = applyReviewOutcome({ missedAt: NOW, lessonId: 'a' }, false, NOW + 1, { lessonId: 'b' })!;
    expect(e.lessonId).toBe('a');
  });
});

describe('dueQuestionIds', () => {
  it('lists due questions, most recently missed first', () => {
    const map: ReviewMap = {
      old: { missedAt: NOW - 100 },
      fresh: { missedAt: NOW },
      fixed: { missedAt: NOW - 50, correctAt: NOW - 10 },
    };
    expect(dueQuestionIds(map)).toEqual(['fresh', 'old']);
  });
});

describe('pruneReview', () => {
  it('drops resolved entries past the TTL, keeps due ones forever', () => {
    const ancient = NOW - RESOLVED_TTL_MS - 1000;
    const map: ReviewMap = {
      staleResolved: { missedAt: ancient - 10, correctAt: ancient },
      freshResolved: { missedAt: NOW - 20, correctAt: NOW - 10 },
      ancientDue: { missedAt: ancient },
    };
    const pruned = pruneReview(map, NOW);
    expect(Object.keys(pruned).sort()).toEqual(['ancientDue', 'freshResolved']);
  });
});

describe('mergeReview', () => {
  it('is a lattice join: latest timestamps win, both sides keep their work', () => {
    const phone: ReviewMap = { q1: { missedAt: NOW }, q2: { missedAt: NOW - 100, correctAt: NOW - 50 } };
    const tablet: ReviewMap = { q1: { missedAt: NOW - 10, correctAt: NOW + 5 }, q3: { missedAt: NOW - 30 } };
    const merged = mergeReview(phone, tablet);
    expect(merged.q1).toEqual({ missedAt: NOW, correctAt: NOW + 5 });
    expect(isDue(merged.q1, NOW + 10)).toBe(false);
    expect(merged.q2).toEqual({ missedAt: NOW - 100, correctAt: NOW - 50 });
    expect(merged.q3).toEqual({ missedAt: NOW - 30 });
  });

  it('is commutative and idempotent', () => {
    const a: ReviewMap = { q1: { missedAt: 5 }, q2: { missedAt: 1, correctAt: 3 } };
    const b: ReviewMap = { q1: { missedAt: 2, correctAt: 9 } };
    expect(mergeReview(a, b)).toEqual(mergeReview(b, a));
    expect(mergeReview(mergeReview(a, b), b)).toEqual(mergeReview(a, b));
  });
});

describe('sameReview / toReviewWire', () => {
  it('sameReview compares the timestamps that matter', () => {
    expect(sameReview({ q: { missedAt: 1 } }, { q: { missedAt: 1 } })).toBe(true);
    expect(sameReview({ q: { missedAt: 1 } }, { q: { missedAt: 2 } })).toBe(false);
    expect(sameReview({ q: { missedAt: 1 } }, {})).toBe(false);
  });

  it('toReviewWire strips undefined fields and empty entries', () => {
    const wire = toReviewWire({
      q1: { missedAt: 1, subjectCode: undefined as any },
      q2: {},
      q3: undefined,
    });
    expect(wire).toEqual({ q1: { missedAt: 1 } });
  });
});

describe('spaced ladder (1, 3, 7 days)', () => {
  it('climbs one rung per due recall and leaves after the fourth', () => {
    let e = applyReviewOutcome(undefined, false, NOW)!;
    let t = NOW;
    for (let i = 0; i < REVIEW_INTERVALS_MS.length; i += 1) {
      t += i === 0 ? 1 : REVIEW_INTERVALS_MS[i - 1];
      e = applyReviewOutcome(e, true, t)!;
      expect(reviewStep(e)).toBe(i + 1);
      expect(nextReviewAt(e)).toBe(t + REVIEW_INTERVALS_MS[i]);
    }
    t += REVIEW_INTERVALS_MS[REVIEW_INTERVALS_MS.length - 1];
    e = applyReviewOutcome(e, true, t)!;
    expect(reviewStep(e)).toBe(LEARNED_STEP);
    expect(isPending(e)).toBe(false);
    expect(nextReviewAt(e)).toBeNull();
  });

  it('a right answer before the return is due earns nothing (no cramming)', () => {
    const first = applyReviewOutcome({ missedAt: NOW }, true, NOW + 1)!;
    expect(applyReviewOutcome(first, true, NOW + 60_000)).toBeNull();
  });

  it('a miss anywhere on the ladder starts over', () => {
    const e = applyReviewOutcome({ missedAt: NOW, correctAt: NOW + 5 * DAY, step: 3 }, false, NOW + 6 * DAY)!;
    expect(e.step).toBeUndefined();
    expect(reviewStep(e)).toBe(0);
    expect(isDue(e, NOW + 6 * DAY)).toBe(true);
  });

  it('entries resolved under the one-answer rule (no step) stay resolved', () => {
    const legacy = { missedAt: NOW, correctAt: NOW + 10 };
    expect(isPending(legacy)).toBe(false);
    expect(isDue(legacy, NOW + 100 * DAY)).toBe(false);
  });

  it('upcoming and soonest list the waiting questions', () => {
    const map: ReviewMap = {
      due: { missedAt: NOW },
      tomorrow: { missedAt: NOW - 10, correctAt: NOW, step: 1 },
      later: { missedAt: NOW - 10, correctAt: NOW, step: 3 },
      done: { missedAt: NOW - 10, correctAt: NOW, step: LEARNED_STEP },
    };
    expect(dueQuestionIds(map, NOW + 1)).toEqual(['due']);
    expect(upcomingQuestionIds(map, NOW + 1)).toEqual(['tomorrow', 'later']);
    expect(soonestReviewAt(map, NOW + 1)).toBe(NOW + DAY);
    expect(dueQuestionIds(map, NOW + DAY)).toEqual(['due', 'tomorrow']);
  });

  it('prune keeps a waiting question however old its last answer', () => {
    const ancient = NOW - RESOLVED_TTL_MS - DAY;
    const map: ReviewMap = { waiting: { missedAt: ancient - 1, correctAt: ancient, step: 2 } };
    expect(Object.keys(pruneReview(map, NOW))).toEqual(['waiting']);
  });

  it('merge carries the step of the latest right answer, drops it after a later miss', () => {
    expect(mergeReviewEntry({ missedAt: 1, correctAt: 5, step: 2 }, { missedAt: 1, correctAt: 3, step: 1 }).step).toBe(2);
    expect(mergeReviewEntry({ missedAt: 9 }, { missedAt: 1, correctAt: 5, step: 2 }).step).toBeUndefined();
    // An older client dropped step on its side: the same streak's step survives.
    expect(mergeReviewEntry({ missedAt: 1, correctAt: 5 }, { missedAt: 1, correctAt: 5, step: 2 }).step).toBe(2);
    // ...but not a step from before a miss the other side saw.
    expect(mergeReviewEntry({ missedAt: 6, correctAt: 8 }, { missedAt: 1, correctAt: 5, step: 3 }).step).toBeUndefined();
  });

  it('merge stays commutative and idempotent with steps', () => {
    const a: ReviewMap = { q: { missedAt: 1, correctAt: 5, step: 2 } };
    const b: ReviewMap = { q: { missedAt: 1, correctAt: 4, step: 1 }, r: { missedAt: 3 } };
    expect(mergeReview(a, b)).toEqual(mergeReview(b, a));
    expect(mergeReview(mergeReview(a, b), b)).toEqual(mergeReview(a, b));
  });

  it('wire and sameReview carry the step', () => {
    expect(toReviewWire({ q: { missedAt: 1, correctAt: 2, step: 1 } })).toEqual({ q: { missedAt: 1, correctAt: 2, step: 1 } });
    expect(sameReview({ q: { missedAt: 1, correctAt: 2, step: 1 } }, { q: { missedAt: 1, correctAt: 2, step: 2 } })).toBe(false);
  });
});
