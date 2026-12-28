import { recapVisible, lastWeekRecap } from '../weekRecap';

describe('recapVisible', () => {
  it('shows on the first open of a week and records the day', () => {
    // 2026-12-30 is a Wednesday; its Monday is 2026-12-28.
    expect(recapVisible(null, '2026-12-30')).toEqual({ show: true, next: { week: '2026-12-28', day: '2026-12-30' } });
    expect(recapVisible({ week: '2026-12-21', day: '2026-12-22' }, '2026-12-28')).toEqual({ show: true, next: { week: '2026-12-28', day: '2026-12-28' } });
  });
  it('keeps showing that day, then reverts', () => {
    const seen = { week: '2026-12-28', day: '2026-12-28' };
    expect(recapVisible(seen, '2026-12-28')).toEqual({ show: true, next: null });
    expect(recapVisible(seen, '2026-12-29')).toEqual({ show: false, next: null });
  });
});

describe('lastWeekRecap', () => {
  const at = (iso: string, h = 12) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); };
  const title = (id: string) => ({ elec: 'Électricité', opt: 'Optique' } as Record<string, string>)[id] ?? id;

  it('counts last week’s study days and the skills mastered that week', () => {
    const r = lastWeekRecap({
      today: '2026-12-28', // Monday
      planStart: '2026-12-08',
      done: { '2026-12-22': true, '2026-12-23': true, '2026-12-24': true, '2026-12-25': true, '2026-12-26': true },
      skills: {
        elec: { n: 8, correct: 7, ewma: 0.8, firstAt: 0, lastAt: 0, recent: [], masteredAt: at('2026-12-24') },
        opt: { n: 8, correct: 7, ewma: 0.8, firstAt: 0, lastAt: 0, recent: [], masteredAt: at('2026-12-15') },
      },
      title,
    });
    expect(r).toEqual({ week: 3, done: 5, total: 6, mastered: ['Électricité'] });
  });

  it('starts counting at the plan’s start', () => {
    const r = lastWeekRecap({ today: '2026-12-29', planStart: '2026-12-24', done: { '2026-12-24': true }, skills: {}, title });
    expect(r).toEqual({ week: 1, done: 1, total: 3, mastered: [] });
  });

  it('is null when the plan began this week', () => {
    expect(lastWeekRecap({ today: '2026-12-30', planStart: '2026-12-28', done: {}, skills: {}, title })).toBeNull();
    expect(lastWeekRecap({ today: '2026-12-30', planStart: null, done: {}, skills: {}, title })).toBeNull();
  });
});
