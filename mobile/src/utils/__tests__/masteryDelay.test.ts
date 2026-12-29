import {
  applyExerciseScore, applyChapterTestResult, lessonMastery, chapterTestCountsForMastery, chapterTestWaitMs,
  proficientSince, CHAPTER_TEST_DELAY_MS,
} from '../mastery';
import { mergeLesson, toWireFormat, sameProgress } from '../masteryMerge';

const T0 = 1_800_000_000_000;
const opts = { minDelayMs: CHAPTER_TEST_DELAY_MS };

describe('48 h between Solide and a chapter test that confirms Maîtrisé', () => {
  it('stamps proficientAt the first time a lesson reaches 100 %', () => {
    const p = applyExerciseScore(undefined, 100, T0)!;
    expect(lessonMastery(p)).toBe('proficient');
    expect(p.proficientAt).toBe(T0);
    expect(proficientSince(p)).toBe(T0);
  });

  it('a chapter test inside 48 h does not promote to mastered', () => {
    const p = applyExerciseScore(undefined, 100, T0)!;
    expect(applyChapterTestResult(p, true, T0 + CHAPTER_TEST_DELAY_MS - 1, opts)).toBeNull();
    expect(chapterTestCountsForMastery(p, T0 + 3_600_000)).toBe(false);
    expect(chapterTestWaitMs(p, T0 + 3_600_000)).toBe(CHAPTER_TEST_DELAY_MS - 3_600_000);
  });

  it('a chapter test after 48 h promotes', () => {
    const p = applyExerciseScore(undefined, 100, T0)!;
    const next = applyChapterTestResult(p, true, T0 + CHAPTER_TEST_DELAY_MS, opts)!;
    expect(lessonMastery(next)).toBe('mastered');
    expect(chapterTestWaitMs(p, T0 + CHAPTER_TEST_DELAY_MS)).toBe(0);
  });

  it('lower steps are never gated, and a test-earned Solide starts the clock', () => {
    const familiar = applyExerciseScore(undefined, 80, T0)!;
    const up = applyChapterTestResult(familiar, true, T0 + 1, opts)!;
    expect(lessonMastery(up)).toBe('proficient');
    expect(up.proficientAt).toBe(T0 + 1);
    expect(applyChapterTestResult(up, true, T0 + 2, opts)).toBeNull();
  });

  it('legacy records: levelUpAt stands in; no date at all is never blocked', () => {
    expect(proficientSince({ bestPct: 100, levelUpAt: T0 })).toBe(T0);
    expect(chapterTestCountsForMastery({ bestPct: 100 }, T0)).toBe(true);
  });

  it('callers that pass no delay keep the old behaviour (web)', () => {
    const p = applyExerciseScore(undefined, 100, T0)!;
    expect(lessonMastery(applyChapterTestResult(p, true, T0 + 1)!)).toBe('mastered');
  });

  it('merge keeps the earliest proficientAt and syncs it', () => {
    const m = mergeLesson({ bestPct: 100, proficientAt: T0 + 5 }, { bestPct: 100, proficientAt: T0 });
    expect(m.proficientAt).toBe(T0);
    expect(toWireFormat({ a: m }).a.proficientAt).toBe(T0);
    expect(sameProgress({ a: { bestPct: 100 } }, { a: m })).toBe(false);
  });
});
