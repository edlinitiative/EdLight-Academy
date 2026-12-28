import { generateCalendar, MOCK_SPACING_DAYS, RAMP_DAYS } from '../studyCalendar';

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
