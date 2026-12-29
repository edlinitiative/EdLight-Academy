import { todayDailySize, dailySizeLabel, DAILY_COUNT, DAILY_MINUTES, dailyMinutesFor, parseDailySize, dailySizeKey } from '../dailyPractice';

describe('todayDailySize (one source for the daily’s count / minutes)', () => {
  it('today’s set first (Temps par jour, the short "On reprend" set)', () => {
    expect(todayDailySize({ todayCount: 5, todayMinutes: 8, count: 10, minutes: 15 })).toEqual({ count: 5, minutes: 8 });
    expect(todayDailySize({ todayCount: 7, count: 7, minutes: 11 })).toEqual({ count: 7, minutes: dailyMinutesFor(7) });
  });
  it('then the usual size, then 10 / 15', () => {
    expect(todayDailySize({ count: 13, minutes: 20 })).toEqual({ count: 13, minutes: 20 });
    expect(todayDailySize({ count: 0, minutes: 0 })).toEqual({ count: DAILY_COUNT, minutes: DAILY_MINUTES });
    expect(todayDailySize(null)).toEqual({ count: DAILY_COUNT, minutes: DAILY_MINUTES });
  });
  it('one meta line, "/" separated, French and Kreyòl', () => {
    expect(dailySizeLabel({ count: 10, minutes: 15 })).toBe('10 questions / 15 min');
    expect(dailySizeLabel({ count: 7, minutes: 11 }, true)).toBe('7 kesyon / 11 min');
  });
});

describe('parseDailySize (the size kept for reminders sent without a plan)', () => {
  it('reads the stored size, else 10 / 15', () => {
    expect(parseDailySize(JSON.stringify({ count: 20, minutes: 30 }))).toEqual({ count: 20, minutes: 30 });
    expect(parseDailySize(null)).toEqual({ count: DAILY_COUNT, minutes: DAILY_MINUTES });
    expect(parseDailySize('{bad')).toEqual({ count: DAILY_COUNT, minutes: DAILY_MINUTES });
    expect(dailySizeKey(null)).toBe('edlight:daily-size:guest');
  });
});
