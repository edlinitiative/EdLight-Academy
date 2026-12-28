import { dayStartKey, parseDayStart, nextDayStart, levelChange, progressedToday, doneBarChoice, type DayStart } from '../homeDay';

const NOW = new Date(2026, 11, 28, 15).getTime();
const DATE = '2026-12-28';
const nc = { key: 'MATH-NSIV:1', title: 'Nombres complexes', subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' };
const cm = { key: 'PHYS-NSIV:12', title: 'Champ magnétique', subject: 'Physique', chapterId: 'PHYS-NSIV:12' };

describe('the day start (R22: "51 → 54 %")', () => {
  it('keys per owner and day', () => {
    expect(dayStartKey(null, DATE)).toBe('edlight:dayStart:guest:2026-12-28');
    expect(dayStartKey('u1', DATE)).toBe('edlight:dayStart:u1:2026-12-28');
  });
  it('takes the first readiness seen before the daily, then keeps it', () => {
    const a = nextDayStart(null, { date: DATE, readiness: 51.2, dailyDone: false, work: [nc, cm] })!;
    expect(a).toEqual({ v: 1, date: DATE, readiness: 51.2, work: [nc, cm] });
    expect(nextDayStart(a, { date: DATE, readiness: 54, dailyDone: true, work: [cm] })).toBeNull();
  });
  it('never records a readiness first seen after the daily as the start', () => {
    const a = nextDayStart(null, { date: DATE, readiness: 54, dailyDone: true, work: [] })!;
    expect(a.readiness).toBeNull();
  });
  it('fills the readiness later in the day when it did not exist yet (guest before the diagnostic)', () => {
    const a = nextDayStart(null, { date: DATE, readiness: null, dailyDone: false, work: [] })!;
    const b = nextDayStart(a, { date: DATE, readiness: 51, dailyDone: false, work: [nc] })!;
    expect(b.readiness).toBe(51);
    expect(b.work).toEqual([nc]);
  });
  it('a stored record of another day is ignored', () => {
    expect(parseDayStart(JSON.stringify({ v: 1, date: '2026-12-27', readiness: 40, work: [] }), DATE)).toBeNull();
    expect(parseDayStart('nope', DATE)).toBeNull();
    const ok = parseDayStart(JSON.stringify({ v: 1, date: DATE, readiness: 40, work: [nc] }), DATE);
    expect(ok?.readiness).toBe(40);
  });
  it('the change shows only when the rounded % moved', () => {
    expect(levelChange(51.2, 54.4)).toEqual({ from: 51, to: 54 });
    expect(levelChange(51.2, 50.6)).toBeNull();
    expect(levelChange(51, 49)).toEqual({ from: 51, to: 49 });
    expect(levelChange(null, 54)).toBeNull();
  });
});

describe('"En progrès" for the rest of the day', () => {
  const start: DayStart = { v: 1, date: DATE, readiness: 51, work: [nc, cm] };
  it('a chapter that left the list and was answered today stays', () => {
    const skills = { 'MATH-NSIV:1': { lastAt: NOW - 3600e3 }, 'PHYS-NSIV:12': { lastAt: NOW - 3600e3 } };
    expect(progressedToday(start, new Set(['PHYS-NSIV:12']), skills, NOW)).toEqual([nc]);
  });
  it('not when it was last answered before today', () => {
    const skills = { 'MATH-NSIV:1': { lastAt: new Date(2026, 11, 27, 20).getTime() } };
    expect(progressedToday(start, new Set(), skills, NOW)).toEqual([]);
  });
  it('nothing without a start', () => {
    expect(progressedToday(null, new Set(), {}, NOW)).toEqual([]);
  });
});

describe('the done bar names what it resumes', () => {
  it('a lesson in progress', () => {
    expect(doneBarChoice({ kind: 'lesson', reason: 'resume', lessonTitle: 'Les suites' }, true)).toEqual({ kind: 'lesson', title: 'Les suites' });
    expect(doneBarChoice({ kind: 'welcome-back', target: { reason: 'resume', lessonTitle: 'Ondes' }, resume: { type: 'lesson' } }, false)).toEqual({ kind: 'lesson', title: 'Ondes' });
  });
  it('a saved activity without a lesson target, by its type', () => {
    expect(doneBarChoice({ kind: 'welcome-back', resume: { type: 'exam', title: 'Physique' } }, true)).toEqual({ kind: 'exam', title: 'Physique' });
  });
  it('nothing in progress: "3 de plus" when there is a chapter, else nothing', () => {
    expect(doneBarChoice({ kind: 'lesson', reason: 'next', lessonTitle: 'X' }, true)).toEqual({ kind: 'more' });
    expect(doneBarChoice(null, true)).toEqual({ kind: 'more' });
    expect(doneBarChoice(null, false)).toEqual({ kind: 'none' });
  });
});
