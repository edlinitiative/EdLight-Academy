import { dayLine, hoursLabel, frequentChapters, tileValue, tileStatus, compactStanding } from '../monBacView';
import type { WeekDay } from '../../../utils/studyCalendar';

const fr = (f: string) => f;
const TODAY = '2026-12-30';
const day = (date: string, state: WeekDay['state'], item: WeekDay['item'] = null): WeekDay => ({ date, state, item });

describe('dayLine', () => {
  it('today shows the plan item and is the start', () => {
    const l = dayLine(day(TODAY, 'today', { date: TODAY, kind: 'practice', subject: 'Physique', minutes: 15, questions: 10 }), TODAY);
    expect(l).toEqual({ kind: 'practice', today: true, subject: 'Physique', minutes: 15, questions: 10 });
  });
  it('a future mock / Bac blanc / rest day shows what is planned', () => {
    expect(dayLine(day('2027-01-02', 'planned', { date: '2027-01-02', kind: 'mock', subject: 'Chimie', minutes: 120 }), TODAY))
      .toEqual({ kind: 'mock', today: false, subject: 'Chimie', minutes: 120 });
    expect(dayLine(day('2027-01-02', 'planned', { date: '2027-01-02', kind: 'bacBlanc', minutes: 180 }), TODAY).kind).toBe('bacBlanc');
    expect(dayLine(day('2027-01-03', 'rest', { date: '2027-01-03', kind: 'rest', minutes: 0 }), TODAY).kind).toBe('rest');
  });
  it('a past day says what happened, never the old plan', () => {
    expect(dayLine(day('2026-12-28', 'done'), TODAY)).toEqual({ kind: 'done', today: false });
    expect(dayLine(day('2026-12-29', 'missed'), TODAY)).toEqual({ kind: 'missed', today: false });
    expect(dayLine(day('2026-12-27', 'rest'), TODAY).kind).toBe('rest');
  });
  it('a day without a plan item says none', () => {
    expect(dayLine(day('2027-01-01', 'planned'), TODAY)).toEqual({ kind: 'none', today: false });
  });
});

describe('hoursLabel', () => {
  it('formats durations', () => {
    expect(hoursLabel(120, fr)).toBe('2 h');
    expect(hoursLabel(150, fr)).toBe('2 h 30');
    expect(hoursLabel(45, fr)).toBe('45 min');
    expect(hoursLabel(0, fr)).toBe('');
    expect(hoursLabel(180, (_f, h) => h)).toBe('3 è');
  });
});

describe('frequentChapters', () => {
  const index = [
    { exam_id: 'p1', subject: 'Mathématiques', year: '2024' },
    { exam_id: 'p2', subject: 'Mathématiques', year: '2022' },
    { exam_id: 'p3', subject: 'Physique', year: '2025' },
    { exam_id: 'out', subject: 'Physique', year: '2025' },
  ];
  const counts: Record<string, Record<string, number>> = {
    p1: { 'MATH:1': 6, 'math.suites': 4, untitled: 30 },
    p2: { 'MATH:1': 3, 'math.suites': 3 },
    p3: { 'PHYS:2': 8, 'MATH:1': 1, rare: 2 },
    out: { 'PHYS:2': 100 },
  };
  const titles: Record<string, string> = { 'MATH:1': 'Fonctions', 'math.suites': 'Suites', 'PHYS:2': 'Ondes', rare: 'Rare' };
  const run = (o: { min?: number; max?: number } = {}) => frequentChapters(index, (e) => e.exam_id !== 'out', {
    titleOf: (id) => titles[id] ?? '', countsOfExam: (id) => counts[id] ?? {}, normalize: (s) => s, ...o,
  });

  it('sums practisable questions across subjects in scope, most first', () => {
    const r = run();
    expect(r.map((c) => [c.chapterId, c.questions])).toEqual([['MATH:1', 10], ['PHYS:2', 8], ['math.suites', 7]]);
  });
  it('keeps the subject that asks the chapter most, papers and newest year', () => {
    const m = run().find((c) => c.chapterId === 'MATH:1')!;
    expect(m).toMatchObject({ subject: 'Mathématiques', title: 'Fonctions', papers: 3, lastYear: 2025 });
  });
  it('drops untitled chapters, chapters under min, and papers out of scope', () => {
    const ids = run().map((c) => c.chapterId);
    expect(ids).not.toContain('untitled');
    expect(ids).not.toContain('rare');
    expect(run().find((c) => c.chapterId === 'PHYS:2')!.questions).toBe(8);
  });
  it('caps at max', () => {
    expect(run({ max: 2 })).toHaveLength(2);
  });
  it('empty index → empty list', () => {
    expect(frequentChapters(null, () => true, { titleOf: () => 'x' })).toEqual([]);
  });
});

describe('tile value and status', () => {
  const s = { pct: 62, note20: 12, weak: 0, verify: 0, statusLoaded: true };
  it('estimate mode speaks /20 only', () => {
    expect(tileValue(s, 'estimate')).toEqual({ value: '12', unit: ' /20', bar: 60 });
    expect(tileValue({ ...s, note20: null }, 'estimate')).toBeNull();
  });
  it('readiness mode speaks %', () => {
    expect(tileValue(s, 'readiness')).toEqual({ value: '62', unit: ' %', bar: 62 });
  });
  it('never a 0 for no data, nothing in light mode', () => {
    expect(tileValue({ ...s, pct: null, note20: null }, 'readiness')).toBeNull();
    expect(tileValue(s, 'none')).toBeNull();
  });
  it('status dot: amber when work or check, green when up to date, none unmeasured / loading', () => {
    expect(tileStatus({ ...s, weak: 2 }, 'readiness')).toBe('warn');
    expect(tileStatus({ ...s, verify: 1 }, 'estimate')).toBe('warn');
    expect(tileStatus(s, 'readiness')).toBe('ok');
    expect(tileStatus({ ...s, pct: null }, 'readiness')).toBeNull();
    expect(tileStatus({ ...s, statusLoaded: false }, 'readiness')).toBeNull();
    expect(tileStatus(s, 'none')).toBeNull();
  });
});

describe('compactStanding', () => {
  const sep = '  /  ';
  it('folds each mode into one line', () => {
    expect(compactStanding({ mode: 'estimate', estimate20: 12, daysLeft: 182 }, sep)).toBe('≈ 12/20  /  182 j');
    expect(compactStanding({ mode: 'readiness', pct: 62, daysLeft: 182 }, sep)).toBe('62 %  /  182 j');
    expect(compactStanding({ mode: 'countdown', daysLeft: 182 }, sep)).toBe('182 j');
    expect(compactStanding({ mode: 'readiness', pct: 40, daysLeft: null }, sep)).toBe('40 %');
    expect(compactStanding({ mode: 'none', daysLeft: 10 }, sep)).toBe('');
  });
});
