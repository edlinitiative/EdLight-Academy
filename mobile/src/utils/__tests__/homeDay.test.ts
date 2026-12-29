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
    // R26: the start stays; only the after-daily % and the gain flag are added.
    const b = nextDayStart(a, { date: DATE, readiness: 54, dailyDone: true, work: [cm] })!;
    expect(b.readiness).toBe(51.2);
    expect(b.work).toEqual([nc, cm]);
    expect(nextDayStart(b, { date: DATE, readiness: 54, dailyDone: true, work: [cm] })).toBeNull();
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

describe('R26: the done hero keeps the day\'s gain after extra sets', () => {
  const { doneDayChange } = require('../homeDay');
  const begin = nextDayStart(null, { date: DATE, readiness: 56, dailyDone: false, work: [] })!;
  it('56 → 60 % after the daily', () => {
    const done = nextDayStart(begin, { date: DATE, readiness: 60, dailyDone: true, work: [] })!;
    expect(doneDayChange(done, 60)).toEqual({ from: 56, to: 60 });
  });
  it('an extra set moves the "to", and the change form stays even back at 56', () => {
    const done = nextDayStart(begin, { date: DATE, readiness: 60, dailyDone: true, work: [] })!;
    const extra = nextDayStart(done, { date: DATE, readiness: 58, dailyDone: true, work: [] })!;
    expect(doneDayChange(extra, 58)).toEqual({ from: 56, to: 58 });
    const back = nextDayStart(extra, { date: DATE, readiness: 56, dailyDone: true, work: [] })!;
    expect(doneDayChange(back, 56)).toEqual({ from: 56, to: 56 });
  });
  it('while the live % reloads, the latest one seen after the daily stands in', () => {
    const done = nextDayStart(begin, { date: DATE, readiness: 60, dailyDone: true, work: [] })!;
    expect(doneDayChange(parseDayStart(JSON.stringify(done), DATE), null)).toEqual({ from: 56, to: 60 });
  });
  it('nothing moved today: no change (the score shows)', () => {
    const same = nextDayStart(begin, { date: DATE, readiness: 56.2, dailyDone: true, work: [] })!;
    expect(doneDayChange(same, 56.2)).toBeNull();
    expect(doneDayChange(null, 60)).toBeNull();
  });
});

describe('the done hero in Mon Bac estimate mode ("≈ 11 → 12/20")', () => {
  const { doneDayChange } = require('../homeDay');
  it('remembers the first /20 before the daily and the latest after it', () => {
    const begin = nextDayStart(null, { date: DATE, readiness: 56, estimate20: 11, dailyDone: false, work: [] })!;
    expect(begin.start20).toBe(11);
    const after = nextDayStart(begin, { date: DATE, readiness: 60, estimate20: 12, dailyDone: true, work: [] })!;
    expect(after).toMatchObject({ start20: 11, after20: 12, gain20: true });
    expect(doneDayChange(after, 12, '20')).toEqual({ from: 11, to: 12 });
    // The % record is kept alongside, untouched.
    expect(doneDayChange(after, 60)).toEqual({ from: 56, to: 60 });
    // Survives a round trip through storage.
    expect(parseDayStart(JSON.stringify(after), DATE)).toMatchObject({ start20: 11, after20: 12, gain20: true });
  });
  it('no change on the /20 when it did not move, nothing when no /20 was seen before the daily', () => {
    const begin = nextDayStart(null, { date: DATE, readiness: 56, estimate20: 11, dailyDone: false, work: [] })!;
    const same = nextDayStart(begin, { date: DATE, readiness: 58, estimate20: 11, dailyDone: true, work: [] })!;
    expect(doneDayChange(same, 11, '20')).toBeNull();
    const late = nextDayStart(null, { date: DATE, readiness: 56, estimate20: 12, dailyDone: true, work: [] })!;
    expect(doneDayChange(late, 12, '20')).toBeNull();
  });
});

describe('MB2 done day', () => {
  const H = require('../homeDay') as typeof import('../homeDay');
  it('shownLevelChange: a rise of ≥ 1 /20 or ≥ 3 %, never flat or a drop', () => {
    expect(H.shownLevelChange({ from: 11, to: 12 }, '20')).toEqual({ from: 11, to: 12 });
    expect(H.shownLevelChange({ from: 12, to: 12 }, '20')).toBeNull();
    expect(H.shownLevelChange({ from: 12, to: 11 }, '20')).toBeNull();
    expect(H.shownLevelChange({ from: 59, to: 61 }, 'pct')).toBeNull();
    expect(H.shownLevelChange({ from: 59, to: 62 }, 'pct')).toEqual({ from: 59, to: 62 });
    expect(H.shownLevelChange({ from: 62, to: 55 }, 'pct')).toBeNull();
    expect(H.shownLevelChange(null, 'pct')).toBeNull();
  });
  it('doneDayFacts leads with what was done, then the rise', () => {
    expect(H.doneDayFacts({ done: { correct: 8, total: 10 }, change: { from: 11, to: 12 }, unit: '20' })).toEqual({
      did: '8/10 justes', didSpoken: '8 justes sur 10',
      change: { from: 11, to: 12, text: '≈ 11 → 12/20', spoken: 'Mon niveau : d’environ 11 à 12 sur 20' },
    });
    expect(H.doneDayFacts({ done: { correct: 8, total: 10 }, change: { from: 59, to: 61 }, unit: 'pct' }).change).toBeNull();
    expect(H.doneDayFacts({ done: null, change: { from: 50, to: 60 }, unit: 'pct' })).toMatchObject({ did: null, change: { text: '50 → 60 %' } });
    expect(H.doneDayFacts({ done: { correct: 7, total: 10 }, change: null, unit: 'pct', t: (_f, h) => h }).did).toBe('7/10 bon');
  });
  it('moreLabel names its object', () => {
    expect(H.moreLabel()).toBe('3 questions de plus');
    expect(H.moreLabel((_f, h) => h)).toBe('3 kesyon anplis');
  });
});
