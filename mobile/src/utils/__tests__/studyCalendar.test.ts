import { bacBlancMeta, bacBlancDayDone, BAC_BLANC_WINDOW_DAYS, generateCalendar, MOCK_SPACING_DAYS, RAMP_DAYS, planAnchor, weekStrip, weekProgress, monthGrid, milestones, daysBetween } from '../studyCalendar';
import { schoolExamDate } from '../../data/schoolExamDates';

const SUBJ = ['Mathématiques', 'Physique', 'Chimie', 'SVT'];
const days = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

describe('generateCalendar', () => {
  const cal = generateCalendar({ today: '2026-12-28', examDate: '2027-06-28', subjects: SUBJ });

  it('one item per day, today → the day before the exam, no overlaps', () => {
    const dates = cal.map((c) => c.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect(dates[0]).toBe('2026-12-28');
    expect(dates[dates.length - 1]).toBe('2027-06-27');
    expect(dates.length).toBe(days('2026-12-28', '2027-06-28'));
  });

  it('a rest day every Sunday and mostly daily practice', () => {
    for (const c of cal) if (new Date(`${c.date}T12:00:00`).getDay() === 0 && c.kind !== 'bacBlanc') expect(c.kind).toBe('rest');
    expect(cal.filter((c) => c.kind === 'practice').length).toBeGreaterThan(cal.length * 0.6);
  });

  it('spaces mocks of one subject by at least 14 days before the final weeks', () => {
    const early = cal.filter((c) => c.kind === 'mock' && days(c.date, '2027-06-28') > RAMP_DAYS);
    for (const s of SUBJ) {
      const ds = early.filter((c) => c.subject === s).map((c) => c.date);
      for (let i = 1; i < ds.length; i++) expect(days(ds[i - 1], ds[i])).toBeGreaterThanOrEqual(MOCK_SPACING_DAYS);
    }
    // Not pushed early: no mock in the first 4 weeks for subjects not ready.
    expect(cal.slice(0, 28).some((c) => c.kind === 'mock')).toBe(false);
  });

  it('ramps up in the last 3 weeks and ends with two Bac blanc Saturdays', () => {
    const ramp = cal.filter((c) => days(c.date, '2027-06-28') <= RAMP_DAYS);
    const before = cal.filter((c) => { const d = days(c.date, '2027-06-28'); return d > RAMP_DAYS && d <= RAMP_DAYS * 2; });
    const mocks = (l: typeof cal) => l.filter((c) => c.kind === 'mock' || c.kind === 'bacBlanc').length;
    expect(mocks(ramp)).toBeGreaterThan(mocks(before));
    const blanc = cal.filter((c) => c.kind === 'bacBlanc');
    expect(blanc).toHaveLength(2);
    for (const b of blanc) expect(new Date(`${b.date}T12:00:00`).getDay()).toBe(6);
  });

  it('ready subjects get a mock on the first Saturday', () => {
    const c2 = generateCalendar({ today: '2026-12-28', examDate: '2027-06-28', subjects: SUBJ, readySubjects: ['Chimie'] });
    const firstMock = c2.find((c) => c.kind === 'mock');
    expect(firstMock).toMatchObject({ date: '2027-01-02', subject: 'Chimie' });
  });

  it('re-plans from a later day without piling up the missed ones', () => {
    const later = generateCalendar({ today: '2027-01-10', examDate: '2027-06-28', subjects: SUBJ, lastMock: {} });
    expect(later[0].date).toBe('2027-01-10');
    expect(later.length).toBe(days('2027-01-10', '2027-06-28'));
    expect(later.every((c) => c.date >= '2027-01-10')).toBe(true);
  });

  it('Université: rolling 8 weeks, no Bac blanc', () => {
    const u = generateCalendar({ today: '2026-12-28', examDate: null, subjects: SUBJ });
    expect(u).toHaveLength(56);
    expect(u.some((c) => c.kind === 'bacBlanc')).toBe(false);
  });
});

describe('planAnchor (one plan, anchored to the exam)', () => {
  const examDates = { bac: '2027-06-28', '9e': '2027-06-14' } as const;
  const base = { today: '2026-12-28', examDates, schoolDate: schoolExamDate };
  it('Bac 2027-06-28 for NS4, 9e 2027-06-14', () => {
    expect(planAnchor({ ...base, exam: 'bac', level: 'terminale' })).toEqual({ kind: 'bac', date: '2027-06-28' });
    expect(planAnchor({ ...base, exam: '9e', level: '9e' })).toEqual({ kind: '9e', date: '2027-06-14' });
    expect(daysBetween('2026-12-28', '2027-06-28')).toBe(182);
  });
  it('pré-fac: the Université visée date when published, else rolling', () => {
    const known = (k: string | null | undefined, today: string) => schoolExamDate(k, today, { FMP: '2027-08-02', ENS: null });
    expect(planAnchor({ ...base, exam: null, level: 'university', targetSchool: 'FMP', schoolDate: known })).toEqual({ kind: 'school', date: '2027-08-02', school: 'FMP' });
    expect(planAnchor({ ...base, exam: null, level: 'university', targetSchool: 'ENS', schoolDate: known })).toEqual({ kind: null, date: null, school: 'ENS' });
    expect(planAnchor({ ...base, exam: null, level: 'university', targetSchool: null })).toMatchObject({ kind: null, date: null });
  });
  it('a past date falls back to rolling', () => {
    expect(schoolExamDate('FMP', '2027-09-01', { FMP: '2027-08-02' })).toBeNull();
    expect(planAnchor({ ...base, today: '2027-07-01', exam: 'bac', level: 'terminale' }).date).toBeNull();
  });
});

describe('week strip, progress, month grid, milestones', () => {
  const items = generateCalendar({ today: '2026-12-30', examDate: '2027-06-28', subjects: SUBJ }); // a Wednesday
  it('Mon → Sun with done / missed / today / rest states', () => {
    const done = new Set(['2026-12-28']);
    const w = weekStrip(items, '2026-12-30', (d) => done.has(d));
    expect(w.map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(w.map((d) => d.state)).toEqual(['done', 'missed', 'today', 'planned', 'planned', 'planned', 'rest']);
    expect(weekProgress(w)).toEqual({ done: 1, total: 6 });
    expect(weekStrip(items, '2026-12-30', () => true)[2].state).toBe('todayDone');
  });
  it('month grid starts on Monday and pads with nulls', () => {
    const g = monthGrid(2027, 0); // January 2027 starts on a Friday
    expect(g[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
  it('J-100 / J-30 / J-7, only the ones still ahead', () => {
    expect(milestones('2027-06-28', '2026-12-28')).toEqual([
      { days: 100, date: '2027-03-20' }, { days: 30, date: '2027-05-29' }, { days: 7, date: '2027-06-21' },
    ]);
    expect(milestones('2027-06-28', '2027-05-01').map((m) => m.days)).toEqual([30, 7]);
    expect(milestones(null, '2026-12-28')).toEqual([]);
  });
});

describe('planWeekNumber', () => {
  it('counts weeks from the plan start, week 1 first', () => {
    const { planWeekNumber } = require('../studyCalendar');
    expect(planWeekNumber(null, '2026-12-28')).toBeNull();
    expect(planWeekNumber('2026-12-28', '2026-12-28')).toBe(1);
    expect(planWeekNumber('2026-12-28', '2027-01-03')).toBe(1);
    expect(planWeekNumber('2026-12-28', '2027-01-04')).toBe(2);
    expect(planWeekNumber('2026-12-28', '2027-02-01')).toBe(6);
    expect(planWeekNumber('2026-12-30', '2026-12-28')).toBe(1);
  });
});

describe('practice rotation, seeded per week', () => {
  const { practiceSubjectOn, weekIndexOf, mondayOf } = require('../studyCalendar');
  it('the same week reads the same whatever day the plan is rebuilt', () => {
    const fromMon = generateCalendar({ today: '2026-12-28', examDate: '2027-06-28', subjects: SUBJ });
    const fromWed = generateCalendar({ today: '2026-12-30', examDate: '2027-06-28', subjects: SUBJ });
    const fromFri = generateCalendar({ today: '2027-01-01', examDate: '2027-06-28', subjects: SUBJ });
    const subj = (cal: any[], d: string) => cal.find((c) => c.date === d)?.subject;
    for (const d of ['2027-01-01', '2027-01-05', '2027-01-07', '2027-01-12']) {
      expect(subj(fromWed, d)).toBe(subj(fromMon, d));
      expect(subj(fromFri, d)).toBe(subj(fromMon, d));
    }
  });
  it('weakest first: Mon 1st, Tue 2nd, Wed 3rd, Thu 1st, Fri 2nd, Sat a rotating 4th+', () => {
    const S = ['Physique', 'Mathématiques', 'Chimie', 'SVT', 'Français'];
    expect(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map((d) => practiceSubjectOn(d, S)))
      .toEqual(['Physique', 'Mathématiques', 'Chimie', 'Physique', 'Mathématiques']);
    const sat1 = practiceSubjectOn('2027-01-02', S);
    const sat2 = practiceSubjectOn('2027-01-09', S);
    expect(['SVT', 'Français']).toContain(sat1);
    expect(sat2).not.toBe(sat1);
    expect(practiceSubjectOn('2027-01-02', ['Physique'])).toBe('Physique');
    expect(weekIndexOf('2026-12-28')).toBe(weekIndexOf('2027-01-03'));
    expect(mondayOf('2027-01-03')).toBe('2026-12-28');
  });
});

describe('rankStudySubjects (weakness × coefficient, never bank order)', () => {
  const { rankStudySubjects } = require('../studyCalendar');
  const BANK = ['Espagnol', 'Anglais', 'Mathématiques', 'Chimie', 'Physique', 'SVT', 'Français'];
  const SMP = { 'Mathématiques': 5, 'Physique': 4, 'Chimie': 3, 'SVT': 2, 'Français': 2, 'Anglais': 2, 'Espagnol': 2 };
  const SVT = { 'SVT': 4, 'Chimie': 3, 'Physique': 3, 'Mathématiques': 3, 'Français': 2, 'Anglais': 2, 'Espagnol': 2 };
  it('no data, science série: Maths, Physique, Chimie, SVT first', () => {
    expect(rankStudySubjects({ available: BANK, coefficients: SMP, track: 'SMP' }).slice(0, 4)).toEqual(['Mathématiques', 'Physique', 'Chimie', 'SVT']);
    expect(rankStudySubjects({ available: BANK, coefficients: SVT, track: 'SVT' }).slice(0, 4)).toEqual(['SVT', 'Mathématiques', 'Physique', 'Chimie']);
  });
  it('no data, no série: a sensible default, not the bank order', () => {
    const r = rankStudySubjects({ available: BANK });
    expect(r.slice(0, 3)).toEqual(['Mathématiques', 'Français', 'Physique']);
    expect(r.indexOf('Espagnol')).toBeGreaterThan(r.indexOf('SVT'));
  });
  it('with data: (1 − readiness) × coefficient', () => {
    const r = rankStudySubjects({ available: BANK, coefficients: SMP, track: 'SMP', pct: { 'Physique': 20, 'Mathématiques': 75, 'Chimie': 30 } });
    // Physique 0.8×4 = 3.2, Chimie 0.7×3 = 2.1, Maths 0.25×5 = 1.25, SVT unknown 0.5×2 = 1.
    expect(r.slice(0, 4)).toEqual(['Physique', 'Chimie', 'Mathématiques', 'SVT']);
  });
});

describe('Bac blanc days (Mon Bac phase 2)', () => {
  it('meta from the composition count: "11 épreuves / 7 jours"', () => {
    expect(BAC_BLANC_WINDOW_DAYS).toBe(7);
    expect(bacBlancMeta(11)).toBe('11 épreuves / 7 jours');
    expect(bacBlancMeta(1)).toBe('1 épreuve / 7 jours');
    expect(bacBlancMeta(11, (_fr, ht) => ht)).toBe('11 eprèv / 7 jou');
    expect(bacBlancMeta(0)).toBeNull();
    expect(bacBlancMeta(null)).toBeNull();
  });
  it('done once a session started on or after the day', () => {
    const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10).getTime();
    expect(bacBlancDayDone('2027-06-12', [])).toBe(false);
    expect(bacBlancDayDone('2027-06-12', [at(2027, 6, 11)])).toBe(false);
    expect(bacBlancDayDone('2027-06-12', [at(2027, 6, 12)])).toBe(true);
    expect(bacBlancDayDone('2027-06-12', [at(2027, 6, 14)])).toBe(true);
  });
  it('the plan still places the two Saturdays', () => {
    const items = generateCalendar({ today: '2027-05-01', examDate: '2027-06-28', subjects: ['Mathématiques', 'Physique'] });
    const bb = items.filter((c) => c.kind === 'bacBlanc');
    expect(bb.map((c) => c.date)).toEqual(['2027-06-19', '2027-06-26']);
  });
});
