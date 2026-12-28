import { weekEndCountdown, RANK_COL } from '../leaderboardCountdown';

const fr = (f: string) => f;

describe('weekEndCountdown (round 8)', () => {
  it('days and hours when more than a day is left', () => {
    // Thursday 10:00 → Monday 00:00 = 3 j 14 h
    expect(weekEndCountdown(fr, new Date(2026, 11, 24, 10, 0))).toBe('fin dans 3 j 14 h');
  });
  it('hours on the last day', () => {
    expect(weekEndCountdown(fr, new Date(2026, 11, 27, 20, 30))).toBe('fin dans 3 h');
  });
  it('minutes under an hour — never "fin dans 0 h"', () => {
    expect(weekEndCountdown(fr, new Date(2026, 11, 27, 23, 23))).toBe('fin dans 37 min');
  });
  it('rank column is 24pt', () => {
    expect(RANK_COL).toBe(24);
  });
});
