/**
 * shared/percentile.ts: who counts, what the aggregate holds, and the words a
 * student can be shown (only "Top X %" at 50 % or better, never a rank).
 */
import {
  STANDING_VERSION, MIN_GROUP, BUCKETS, POOLABLE_SUBJECTS,
  eligible, ownEligible, buildPercentiles, percentilesDoc, histogramOf, topPercent, ladderStep,
  percentileView, percentileLabel, buildStanding, groupKeys, groupKey, pooledKey,
  type PercentilesDoc,
} from '../../shared/percentile';

const NOW = Date.UTC(2026, 11, 28, 5, 15);
const DAY = 86_400_000;

const sub = (pct: number, over: Partial<{ q: number; lastAt: number }> = {}) => ({ pct, q: 30, lastAt: NOW - DAY, ...over });
const standing = (track: string, subjects: Record<string, any>, over: Record<string, unknown> = {}) => ({
  v: STANDING_VERSION, exam: 'bac', track, dayKey: '2026-12-27', updatedAtMs: NOW - DAY, subjects, ...over,
});
/** `n` students of a série, readiness spread evenly from `lo` to `hi` in one subject. */
const cohort = (track: string, subject: string, n: number, lo = 0, hi = 99) =>
  Array.from({ length: n }, (_, i) => standing(track, { [subject]: sub(lo + ((hi - lo) * i) / Math.max(1, n - 1)) }));

describe('eligible', () => {
  it('needs 20 answers, an answer in the last 30 days, a standing from the last 7 days and the current version', () => {
    const st = { v: STANDING_VERSION, updatedAtMs: NOW - DAY };
    expect(eligible(sub(60), st, NOW)).toBe(true);
    expect(eligible(sub(60, { q: 19 }), st, NOW)).toBe(false);
    expect(eligible(sub(60, { lastAt: NOW - 31 * DAY }), st, NOW)).toBe(false);
    expect(eligible(sub(60), { ...st, updatedAtMs: NOW - 8 * DAY }, NOW)).toBe(false);
    expect(eligible(sub(60), { ...st, v: STANDING_VERSION + 1 }, NOW)).toBe(false);
    expect(eligible({ pct: 'x' as any, q: 30, lastAt: NOW }, st, NOW)).toBe(false);
  });
});

describe('buildPercentiles', () => {
  it('omits groups below 50 and keeps the ones at 50', () => {
    const { groups } = buildPercentiles([...cohort('SMP', 'Mathématiques', 50), ...cohort('SVT', 'Mathématiques', 49)], NOW);
    expect(Object.keys(groups)).toEqual([groupKey('SMP', 'Mathématiques')]);
    expect(groups['bac:SMP:Mathématiques'].n).toBe(50);
  });

  it('histogram has 20 buckets and sums to n', () => {
    const { groups } = buildPercentiles(cohort('SMP', 'Physique', 63), NOW);
    const g = groups['bac:SMP:Physique'];
    expect(g.hist).toHaveLength(BUCKETS);
    expect(g.hist.reduce((a, b) => a + b, 0)).toBe(63);
  });

  it('never pools Maths, Physique, Chimie, SVT, Économie, Art & Musique across séries', () => {
    const subjects = ['Mathématiques', 'Physique', 'Chimie', 'SVT', 'Économie', 'Art & Musique'];
    const all = ['SMP', 'SVT', 'SES'].flatMap((t) => subjects.flatMap((s) => cohort(t, s, 20)));
    const { groups } = buildPercentiles(all, NOW);
    expect(groups).toEqual({});
    for (const s of subjects) expect(POOLABLE_SUBJECTS.has(s)).toBe(false);
  });

  it('pools only the common subjects, across séries', () => {
    const all = [...cohort('SMP', 'Anglais', 20), ...cohort('SVT', 'Anglais', 20), ...cohort('SES', 'Anglais', 20)];
    const { groups } = buildPercentiles(all, NOW);
    expect(Object.keys(groups)).toEqual([pooledKey('Anglais')]);
    expect(groups['bac:*:Anglais'].n).toBe(60);
  });

  it('clamps out-of-range values and drops malformed ones', () => {
    const list = [
      ...cohort('SMP', 'Mathématiques', 48),
      standing('SMP', { Mathématiques: sub(140) }),
      standing('SMP', { Mathématiques: sub(-5) }),
      standing('SMP', { Mathématiques: { pct: 'lots', q: 30, lastAt: NOW } }),
      standing('PREFAC', { Mathématiques: sub(50) }),
      standing('SMP', { 'Hacking': sub(50) }),
      { exam: '9e', track: 'SMP', subjects: {} },
      null,
    ];
    const g = buildPercentiles(list, NOW).groups['bac:SMP:Mathématiques'];
    expect(g.n).toBe(50);
    expect(g.hist[BUCKETS - 1]).toBeGreaterThanOrEqual(1); // 140 → 100
    expect(g.hist[0]).toBeGreaterThanOrEqual(2); // -5 → 0, plus the cohort's 0
  });

  it('the document holds counts only', () => {
    const doc = percentilesDoc(cohort('SMP', 'Mathématiques', 55), NOW);
    expect(Object.keys(doc).sort()).toEqual(['generatedAtMs', 'groups', 'minN', 'v', 'windowDays']);
    expect(Object.keys(doc.groups['bac:SMP:Mathématiques']).sort()).toEqual(['hist', 'n']);
    expect(doc.minN).toBe(MIN_GROUP);
  });

  it('groupKeys: série key always, pooled key for the common subjects', () => {
    expect(groupKeys({ track: 'SVT', subjects: { Anglais: sub(1), Chimie: sub(1) } as any })).toEqual({
      Anglais: ['bac:SVT:Anglais', 'bac:*:Anglais'], Chimie: ['bac:SVT:Chimie'],
    });
  });
});

describe('topPercent + ladderStep', () => {
  const values = Array.from({ length: 100 }, (_, i) => i); // one student per point
  const hist = histogramOf(values);

  it('best student → 1–2 %, median → 50, deterministic', () => {
    expect(ladderStep(topPercent(hist, 100, 99))).toBe(5); // 5 share the top bucket: 2.5 % → 5
    const alone = histogramOf([...Array(49).fill(10), 97]);
    expect(ladderStep(topPercent(alone, 50, 97))).toBe(1); // 0.5 / 50 = 1 %
    expect(topPercent(hist, 100, 50)).toBe(topPercent(hist, 100, 50));
    expect(ladderStep(topPercent(hist, 100, 50))).toBe(50); // 45 above + 2.5 = 47.5 → 50
  });

  it('rounds up to the ladder and refuses past 50', () => {
    expect(ladderStep(7)).toBe(10);
    expect(ladderStep(10)).toBe(10);
    expect(ladderStep(0.2)).toBe(1);
    expect(ladderStep(50)).toBe(50);
    expect(ladderStep(51)).toBeNull();
    expect(ladderStep(null)).toBeNull();
  });

  it('ties in a bucket share the half-bucket rule', () => {
    const h = histogramOf([...Array(40).fill(20), ...Array(10).fill(80)]);
    expect(topPercent(h, 50, 81)).toBe(10); // 5 / 50
    expect(topPercent(h, 50, 84)).toBe(10); // same bucket, same answer
  });
});

describe('percentileView + percentileLabel', () => {
  const doc = (groups: PercentilesDoc['groups'], over: Partial<PercentilesDoc> = {}): PercentilesDoc => ({
    v: STANDING_VERSION, generatedAtMs: NOW - DAY, windowDays: 30, minN: MIN_GROUP, groups, ...over,
  });
  const smpMaths = buildPercentiles(cohort('SMP', 'Mathématiques', 63), NOW).groups;
  const base = { track: 'SMP', subject: 'Mathématiques', trend30: 6, optedIn: true, now: NOW };

  it('top 50 % or better → Top X % with the real n', () => {
    const v = percentileView({ ...base, doc: doc(smpMaths), own: sub(95) });
    // 3 of 63 share the top bucket: 1.5 / 63 = 2.4 % → Top 5 %.
    expect(v).toEqual({ kind: 'top', step: 5, n: 63, pooled: false });
    expect(percentileLabel(v, { track: 'SMP' })).toEqual({ value: 'Top 5 %', meta: 'parmi 63 élèves SMP', spoken: 'Top 5 % parmi 63 élèves SMP sur EdLight Academy' });
    expect(percentileLabel(v, { track: 'SMP', ht: true })?.meta).toBe('pami 63 elèv SMP');
  });

  it('below the top half → the progress line only when ≥ 2 points, else nothing', () => {
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(20) })).toEqual({ kind: 'progress', points: 6 });
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(20), trend30: 1 })).toBeNull();
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(20), trend30: -8 })).toBeNull();
    expect(percentileLabel({ kind: 'progress', points: 6 }, { track: 'SMP' })?.value).toBe('+6 pts en 30 j');
    expect(percentileLabel({ kind: 'progress', points: 6 }, { track: 'SMP', ht: true })?.value).toBe('+6 pwen nan 30 j');
  });

  it('no group yet (the dark launch) → own progress when true, else nothing', () => {
    expect(percentileView({ ...base, doc: doc({}), own: sub(95) })).toEqual({ kind: 'progress', points: 6 });
    expect(percentileView({ ...base, doc: null, own: sub(95), trend30: null })).toBeNull();
  });

  it('a stale aggregate (> 3 days) shows no rank', () => {
    const v = percentileView({ ...base, doc: doc(smpMaths, { generatedAtMs: NOW - 4 * DAY }), own: sub(95), trend30: 0 });
    expect(v).toBeNull();
  });

  it('opted out, guest, or own numbers not eligible → no rank', () => {
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(95), optedIn: false, trend30: 0 })).toBeNull();
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(95), signedIn: false })).toBeNull();
    expect(percentileView({ ...base, doc: doc(smpMaths), own: sub(95, { q: 5 }), trend30: 0 })).toBeNull();
  });

  it('a group under minN in the document is never used', () => {
    const tiny = { 'bac:SMP:Mathématiques': { n: 10, hist: histogramOf(Array(10).fill(10)) } };
    expect(percentileView({ ...base, doc: doc(tiny), own: sub(95), trend30: 0 })).toBeNull();
  });

  it('pooled meta when the série group is missing', () => {
    const pooled = buildPercentiles(['SMP', 'SVT', 'SES'].flatMap((t) => cohort(t, 'Philosophie', 40)), NOW).groups;
    const v = percentileView({ ...base, subject: 'Philosophie', doc: doc(pooled), own: sub(99) });
    expect(v).toMatchObject({ kind: 'top', n: 120, pooled: true });
    expect(percentileLabel(v, { track: 'SMP' })?.meta).toBe('parmi 120 élèves de Terminale');
    expect(percentileLabel(v, { track: 'SMP', ht: true })?.meta).toBe('pami 120 elèv Tèminal');
  });

  it('never says Haïti, bottom or a rank number', () => {
    const words = JSON.stringify([
      percentileLabel({ kind: 'top', step: 50, n: 63, pooled: false }, { track: 'SMP' }),
      percentileLabel({ kind: 'top', step: 1, n: 63, pooled: true }, { track: 'SMP', ht: true }),
    ]);
    expect(words).not.toMatch(/Ha[iï]ti|bottom|dernier|moyenne|\d+(e|ᵉ)\b/i);
  });
});

describe('buildStanding', () => {
  it('keeps the measured subjects only, rounded, and names the série', () => {
    const s = buildStanding({
      track: 'SMP', now: NOW, dayKey: '2026-12-28',
      rows: [
        { subject: 'Mathématiques', pct: 61.6, questions: 48, lastAt: NOW - DAY },
        { subject: 'Physique', pct: null, questions: 0, lastAt: 0 },
        { subject: 'Nope', pct: 50, questions: 30 },
      ],
    });
    expect(s).toEqual({ v: STANDING_VERSION, exam: 'bac', track: 'SMP', dayKey: '2026-12-28', updatedAtMs: NOW, subjects: { Mathématiques: { pct: 62, q: 48, lastAt: NOW - DAY } } });
  });
  it('nothing to publish → null; unknown série → null', () => {
    expect(buildStanding({ track: 'SMP', now: NOW, dayKey: 'd', rows: [] })).toBeNull();
    expect(buildStanding({ track: 'PREFAC', now: NOW, dayKey: 'd', rows: [{ subject: 'Mathématiques', pct: 50, questions: 30 }] })).toBeNull();
  });
});
