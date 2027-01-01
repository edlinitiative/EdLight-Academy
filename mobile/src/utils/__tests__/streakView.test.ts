import { liveStreak, streakWeek } from '../streakView';

const NOW = new Date(2026, 11, 31); // Thursday

describe('liveStreak', () => {
  const s = { currentStreak: 5, streakFreezes: 0 };
  it('keeps a run studied today or yesterday', () => {
    expect(liveStreak({ ...s, lastActivityDate: '2026-12-31' }, NOW)).toBe(5);
    expect(liveStreak({ ...s, lastActivityDate: '2026-12-30' }, NOW)).toBe(5);
  });
  it('reads 0 once a day is missed, unless a freeze covers it', () => {
    expect(liveStreak({ ...s, lastActivityDate: '2026-12-29' }, NOW)).toBe(0);
    expect(liveStreak({ ...s, streakFreezes: 1, lastActivityDate: '2026-12-29' }, NOW)).toBe(5);
    expect(liveStreak({ ...s, streakFreezes: 1, lastActivityDate: '2026-12-28' }, NOW)).toBe(0);
  });
});

describe('streakWeek', () => {
  it('runs Monday to Sunday with the stored days', () => {
    const w = streakWeek(['2026-12-28', '2026-12-31'], ['2026-12-29'], NOW);
    expect(w.map((d) => d.state)).toEqual(['done', 'frozen', 'open', 'done', 'open', 'open', 'open']);
    expect(w.findIndex((d) => d.today)).toBe(3);
  });
});
