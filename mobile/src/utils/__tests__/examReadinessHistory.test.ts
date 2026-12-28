import { buildReadinessHistory, historyCutoffs, trendOver, endOfWeek, valueAt } from '../examReadinessHistory';
import { buildPreparation } from '../examReadiness';

const norm = (s: string) => s;
const DAY = 86_400_000;
const T0 = new Date(2026, 8, 7, 10).getTime(); // a Monday
const INDEX = [
  { exam_id: 'm1', level: 'baccalaureat', subject: 'Mathématiques' },
  { exam_id: 'm2', level: 'baccalaureat', subject: 'Mathématiques' },
  { exam_id: 'c1', level: 'baccalaureat', subject: 'Chimie' },
];
const res = (id: string, pct: number, t: number) => ({ id, submitted_at_ms: t, summary: { percentage: pct, correctCount: 5, incorrectCount: 5 } });
const RESULTS = [res('m1', 40, T0), res('c1', 60, T0 + 3 * DAY), res('m2', 80, T0 + 10 * DAY)];
const base = { exam: 'bac' as const, index: INDEX, normalize: norm, subjects: ['Mathématiques', 'Chimie', 'Physique'] };

describe('buildReadinessHistory', () => {
  const h = buildReadinessHistory({ ...base, results: RESULTS });

  it('has one point per attempt while there are few, in date order', () => {
    expect(h.overall.map((p) => p.t)).toEqual([T0, T0 + 3 * DAY, T0 + 10 * DAY]);
    for (let i = 1; i < h.overall.length; i++) expect(h.overall[i].t).toBeGreaterThan(h.overall[i - 1].t);
  });

  it('uses today’s formula: the last point equals the current readiness', () => {
    // The newer Maths paper weighs a little more (recency): 40/80 → 61, not 60.
    expect(h.overall.map((p) => p.value)).toEqual([40, 50, 61]);
    expect(h.overall[h.overall.length - 1].value).toBe(buildPreparation({ ...base, results: RESULTS }).overall);
  });

  it('breaks it down by subject, leaving out subjects with no attempt', () => {
    expect(h.bySubject['Mathématiques'].map((p) => p.value)).toEqual([40, 40, 61]);
    expect(h.bySubject['Chimie'].map((p) => p.value)).toEqual([60, 60]);
    expect(h.bySubject['Physique']).toBeUndefined();
  });

  it('is empty without attempts', () => {
    expect(buildReadinessHistory({ ...base, results: [] })).toEqual({ overall: [], bySubject: {} });
  });
});

describe('historyCutoffs', () => {
  it('switches to week ends when there are many attempts, last point at the last attempt', () => {
    const many = Array.from({ length: 20 }, (_, i) => res('m1', 50, T0 + i * DAY));
    const cuts = historyCutoffs(many);
    expect(cuts.length).toBeLessThan(20);
    expect(cuts[0]).toBe(endOfWeek(T0));
    expect(cuts[cuts.length - 1]).toBe(T0 + 19 * DAY);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i]).toBeGreaterThan(cuts[i - 1]);
  });
});

describe('trendOver', () => {
  it('compares now with 30 days ago, null when there was nothing then', () => {
    const s = [{ t: T0, value: 40 }, { t: T0 + 40 * DAY, value: 55 }];
    expect(trendOver(s, 30, T0 + 41 * DAY)).toBe(15);
    expect(trendOver(s, 30, T0 + 10 * DAY)).toBeNull(); // nothing 30 days before
    expect(trendOver([{ t: T0, value: 40 }], 30, T0 + DAY)).toBeNull();
    expect(valueAt(s, T0 - 1)).toBeNull();
  });
});
