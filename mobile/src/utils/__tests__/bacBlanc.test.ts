jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import {
  composeBacBlanc, clockOf, paperScore, snapshotOf, refreshSnapshot, bacBlancReport, bacBlancView, sessionStatus,
  mergeSessions, newSession, startPaper, updatePaper, focusChapters, draftBeforeDeadline, expiredPapers, closeSession,
  compositionMeta, priorSessionOf, PENDING_GRACE_MS, DEADLINE_GRACE_MS,
  type BacBlancSession, type ItemMark, type SessionPaper, type Composition,
} from '../bacBlanc';
import { scopeFilter } from '../monBac';
import { TRACK_COEFFICIENTS } from '../../config/trackConfig';

const DAY = 86_400_000;
const T0 = new Date(2027, 4, 1, 9, 0).getTime();
const SMP = TRACK_COEFFICIENTS.SMP as Record<string, number>;
const SES = TRACK_COEFFICIENTS.SES as Record<string, number>;

let n = 0;
const paper = (subject: string, year: string | number, extra: Record<string, unknown> = {}) => ({
  exam_id: `${subject}-${year}-${n++}`, level: 'baccalaureat', subject, year: String(year),
  duration_minutes: 180, total_points: 100, tracks: ['ALL'], ...extra,
});

// A small catalogue slice: SMP has every subject but Français / Art & Musique / Informatique.
function catalog() {
  n = 0;
  return [
    paper('Mathématiques', 2024, { exam_id: 'maths-2024', tracks: ['SMP'] }),
    paper('Mathématiques', 2023, { exam_id: 'maths-2023', tracks: ['SMP'] }),
    paper('Mathématiques', 2025, { exam_id: 'maths-2025-ses', tracks: ['SES'] }),
    paper('Physique', 2024, { exam_id: 'phys-2024', tracks: ['SMP', 'SVT'] }),
    paper('Chimie', 2023, { exam_id: 'chim-2023' }),
    paper('Chimie', 2024, { exam_id: 'chim-2024-hidden', hidden: true }),
    paper('SVT', 2022, { exam_id: 'svt-2022' }),
    paper('Anglais', 2024, { exam_id: 'ang-2024a' }),
    paper('Anglais', 2024, { exam_id: 'ang-2024b' }),
    paper('Espagnol', 2021, { exam_id: 'esp-2021' }),
    paper('Philosophie', 2025, { exam_id: 'philo-2025' }),
    paper('Histoire-Géo', 2023, { exam_id: 'hg-2023' }),
    paper('Kreyòl', 2025, { exam_id: 'kr-2025', duration_minutes: undefined }),
    paper('Kreyòl', 2024, { exam_id: 'kr-2024', duration_minutes: 120 }),
    paper('Économie', 2018, { exam_id: 'eco-2018', total_points: 140 }),
  ];
}
const smpScope = scopeFilter({ kind: 'bac', track: 'SMP', school: null });

describe('composeBacBlanc', () => {
  it('SMP: one paper per subject with papers, the rest to missing', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set() });
    expect(c.papers.map((p) => p.subject)).toEqual([
      'Mathématiques', 'Physique', 'Chimie', 'Anglais', 'Espagnol', 'Histoire-Géo', 'Philosophie', 'SVT', 'Économie', 'Kreyòl',
    ]);
    expect(c.missing.map((m) => m.subject).sort()).toEqual(['Art & Musique', 'Français', 'Informatique']);
    expect(c.missing.every((m) => m.reason === 'no_paper')).toBe(true);
    const maths = c.papers[0];
    expect(maths).toMatchObject({ examId: 'maths-2024', year: 2024, minutes: 180, points: 100, coef: 5 });
  });
  it('ALL + SMP papers in, SES-only out; hidden papers never chosen', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set() });
    const ids = c.papers.map((p) => p.examId);
    expect(ids).not.toContain('maths-2025-ses');
    expect(ids).not.toContain('chim-2024-hidden');
    expect(ids).toContain('chim-2023');
  });
  it('seen papers are skipped', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set(['maths-2024']) });
    expect(c.papers.find((p) => p.subject === 'Mathématiques')?.examId).toBe('maths-2023');
  });
  it('timed preferred over a newer untimed paper (Kreyòl 2025 untimed → 2024 timed)', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set() });
    expect(c.papers.find((p) => p.subject === 'Kreyòl')).toMatchObject({ examId: 'kr-2024', minutes: 120 });
  });
  it('an untimed paper keeps minutes null (nothing invented)', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set(['kr-2024']) });
    expect(c.papers.find((p) => p.subject === 'Kreyòl')).toMatchObject({ examId: 'kr-2025', minutes: null });
  });
  it('a barème other than 100 gives points null', () => {
    const c = composeBacBlanc({ index: catalog(), coefficients: SMP, inScope: smpScope, seen: new Set() });
    expect(c.papers.find((p) => p.subject === 'Économie')?.points).toBeNull();
  });
  it('same year twice: a stable order; the newest year wins over an older better-covered one', () => {
    const index = [
      paper('Mathématiques', 2020, { exam_id: 'm-2020-b' }),
      paper('Mathématiques', 2020, { exam_id: 'm-2020-a' }),
    ];
    const c = composeBacBlanc({ index, coefficients: { Mathématiques: 5 }, inScope: () => true, seen: new Set() });
    expect(c.papers[0].examId).toBe('m-2020-a');
    const idx2 = [
      paper('Mathématiques', 2021, { exam_id: 'm-2021' }),
      paper('Mathématiques', 2019, { exam_id: 'm-2019' }),
      paper('Physique', 2019, { exam_id: 'p-2019' }),
      paper('Chimie', 2019, { exam_id: 'c-2019' }),
    ];
    const c2 = composeBacBlanc({ index: idx2, coefficients: { Mathématiques: 5, Physique: 4, Chimie: 3 }, inScope: () => true, seen: new Set() });
    expect(c2.papers[0].examId).toBe('m-2021');
  });
  it('every paper of a subject seen: the least recently attempted (no paper invented)', () => {
    const c = composeBacBlanc({
      index: catalog(), coefficients: SMP, inScope: smpScope,
      seen: new Set(['maths-2024', 'maths-2023']),
      lastSeenAt: { 'maths-2024': T0 - DAY, 'maths-2023': T0 - 10 * DAY },
    });
    expect(c.papers.find((p) => p.subject === 'Mathématiques')?.examId).toBe('maths-2023');
  });
  it('SES: Français (coef 3) has no paper', () => {
    const sesScope = scopeFilter({ kind: 'bac', track: 'SES', school: null });
    const c = composeBacBlanc({ index: catalog(), coefficients: SES, inScope: sesScope, seen: new Set() });
    expect(c.missing.map((m) => m.subject)).toContain('Français');
    expect(c.papers.find((p) => p.subject === 'Mathématiques')?.examId).toBe('maths-2025-ses');
  });
  it('compositionMeta', () => {
    expect(compositionMeta(11)).toBe('11 épreuves / 7 jours');
    expect(compositionMeta(11, (_fr, ht) => ht)).toBe('11 eprèv / 7 jou');
  });
});

describe('clockOf', () => {
  const p = startPaper({ subject: 'Chimie', examId: 'x', year: 2023, minutes: 180, points: 100, coef: 3, updatedAtMs: 0 }, T0);
  it('remaining from the wall clock (leaving the app 10 min = 10 min gone)', () => {
    expect(p.deadlineMs).toBe(T0 + 180 * 60_000);
    expect(clockOf(p, T0 + 10 * 60_000)).toEqual({ remainingMs: 170 * 60_000, expired: false });
  });
  it('expired at and after the deadline', () => {
    expect(clockOf(p, T0 + 180 * 60_000)).toEqual({ remainingMs: 0, expired: true });
    expect(clockOf(p, T0 + 200 * 60_000).expired).toBe(true);
  });
  it('untimed → null', () => {
    const u = startPaper({ subject: 'Kreyòl', examId: 'k', year: 2025, minutes: null, points: null, coef: 1, updatedAtMs: 0 }, T0);
    expect(u.deadlineMs).toBeNull();
    expect(clockOf(u, T0 + DAY)).toEqual({ remainingMs: null, expired: false });
  });
  it('the start is fixed once', () => {
    expect(startPaper(p, T0 + 5000).startedAtMs).toBe(T0);
  });
  it('answers saved after the deadline are ignored', () => {
    const dl = T0 + 1000;
    expect(draftBeforeDeadline({ updated_at_ms: dl - 1 }, dl)).toBe(true);
    expect(draftBeforeDeadline({ updated_at_ms: dl + DEADLINE_GRACE_MS }, dl)).toBe(true);
    expect(draftBeforeDeadline({ updated_at_ms: dl + DEADLINE_GRACE_MS + 1 }, dl)).toBe(false);
    expect(draftBeforeDeadline({}, dl)).toBe(true);
    expect(draftBeforeDeadline(null, dl)).toBe(false);
  });
});

const item = (status: string, awarded: number, maxPoints: number, extra: Partial<ItemMark> = {}): ItemMark => ({ status, awarded, maxPoints, ...extra });

describe('paperScore', () => {
  it('unanswered counts 0 in marked', () => {
    const s = paperScore({ submittedAtMs: T0, items: [item('correct', 10, 10), item('unanswered', 0, 10)] });
    expect(s).toMatchObject({ earned: 10, markedMax: 20, available: 20, coverage: 1, note20: 10 });
  });
  it('ungraded → pending, excluded; manual excluded from both earned and marked', () => {
    const s = paperScore({ submittedAtMs: T0, items: [item('correct', 30, 40), item('ungraded', 0, 40, { ai: true }), item('manual', 0, 20)] });
    expect(s.markedMax).toBe(40);
    expect(s.available).toBe(100);
    expect(s.pending).toBe(40);
    expect(s.coverage).toBeCloseTo(0.4);
    expect(s.note20).toBeNull(); // coverage < 0.5
  });
  it('AI-graded points count, and are counted', () => {
    const s = paperScore({ submittedAtMs: T0, items: [item('correct', 40, 40), item('partial', 30, 60, { ai: true })] });
    expect(s.note20).toBe(14); // 70/100 × 20
    expect(s.aiPoints).toBe(60);
  });
  it('choice groups: the not-chosen option leaves the total', () => {
    const s = paperScore({ submittedAtMs: T0, items: [item('correct', 50, 50), item('incorrect', 0, 50), item('not_chosen', 0, 50)] });
    expect(s.available).toBe(100);
    expect(s.note20).toBe(10);
  });
  it('snapshotOf: ungraded flagged ai, missing barème = 1 pt, chapters kept', () => {
    const snap = snapshotOf({
      questions: [{ points: 4 }, {}, { points: 6 }],
      results: [{ status: 'correct', awarded: 4, maxPoints: 4 }, { status: 'incorrect' }, { status: 'ungraded', awarded: 0, maxPoints: 0 }],
      submittedAtMs: T0,
      chaptersOf: (_q, i) => (i === 1 ? ['CH-1'] : []),
    });
    expect(snap.items).toEqual([
      { status: 'correct', awarded: 4, maxPoints: 4 },
      { status: 'incorrect', awarded: 0, maxPoints: 1, chapters: ['CH-1'] },
      { status: 'ungraded', awarded: 0, maxPoints: 6, ai: true },
    ]);
  });
});

describe('refreshSnapshot', () => {
  const snap = { submittedAtMs: T0, items: [item('correct', 5, 5), item('ungraded', 0, 15, { ai: true, chapters: ['C'] })] };
  it('copies statuses when the attempt stamp matches', () => {
    const out = refreshSnapshot(snap, { submitted_at_ms: T0, results: [{ status: 'correct', awarded: 5, maxPoints: 5 }, { status: 'partial', awarded: 9, maxPoints: 15 }] });
    expect(out.items[1]).toEqual({ status: 'partial', awarded: 9, maxPoints: 15, ai: true, chapters: ['C'] });
  });
  it('a retake (another stamp) changes nothing', () => {
    const out = refreshSnapshot(snap, { submitted_at_ms: T0 + 1, results: [{ status: 'incorrect', awarded: 0, maxPoints: 5 }, { status: 'correct', awarded: 15, maxPoints: 15 }] });
    expect(out).toBe(snap);
  });
});

// ── Sessions ─────────────────────────────────────────────────────────────────

function composition(subjects: Array<[string, number]>, missing: Array<[string, number]> = []): Composition {
  return {
    papers: subjects.map(([subject, coef], i) => ({ subject, examId: `e-${subject}`, year: 2024 - i, minutes: 180, points: 100, coef })),
    missing: missing.map(([subject, coef]) => ({ subject, coef, reason: 'no_paper' as const })),
  };
}
/** Hand in `subject` with `pct` % of 100 marked points right (optionally some AI / pending). */
function handIn(s: BacBlancSession, subject: string, items: ItemMark[], at: number, extra: Partial<SessionPaper> = {}): BacBlancSession {
  return updatePaper(s, subject, (p) => ({ ...startPaper(p, at - 60 * 60_000), handedInAtMs: at, snapshot: { submittedAtMs: at, items }, ...extra }), at);
}
const pctItems = (pct: number, chapter?: string): ItemMark[] => [
  item('correct', pct, pct, chapter ? { chapters: [chapter] } : {}),
  item('incorrect', 0, 100 - pct, chapter ? { chapters: [chapter] } : {}),
];

const SMP_COMP = composition(
  [['Mathématiques', 5], ['Physique', 4], ['Chimie', 3], ['Anglais', 2], ['Philosophie', 2], ['Kreyòl', 1]],
  [['Français', 2], ['Art & Musique', 1]],
);
const LET_COMP = composition([['Philosophie', 4], ['Anglais', 3], ['Histoire-Géo', 3]], [['Français', 5]]);

describe('bacBlancReport', () => {
  it('moyenne = Σ coef × note / Σ coef over noted subjects (hand-computed)', () => {
    let s = newSession({ id: 's1', track: 'SMP', composition: SMP_COMP, now: T0 });
    s = handIn(s, 'Mathématiques', pctItems(70), T0 + DAY); // 14
    s = handIn(s, 'Physique', pctItems(50), T0 + DAY); // 10
    s = handIn(s, 'Chimie', pctItems(60), T0 + DAY); // 12
    const r = bacBlancReport(s, { now: T0 + 2 * DAY });
    // (5×14 + 4×10 + 3×12) / 12 = 146 / 12 = 12.1667; coefficients 12 of 17 ≥ 60 %.
    expect(r.moyenne).toBeCloseTo(146 / 12, 6);
    expect(r.noted).toBe(3);
    expect(r.total).toBe(6);
  });
  it('gate: < 3 subjects, or < 60 % of the coefficients → no moyenne', () => {
    let s = newSession({ id: 's1', track: 'SMP', composition: SMP_COMP, now: T0 });
    s = handIn(s, 'Mathématiques', pctItems(70), T0 + DAY);
    s = handIn(s, 'Physique', pctItems(50), T0 + DAY);
    expect(bacBlancReport(s, { now: T0 + 2 * DAY }).moyenne).toBeNull();
    let w = newSession({ id: 's2', track: 'SMP', composition: SMP_COMP, now: T0 });
    w = handIn(w, 'Anglais', pctItems(70), T0 + DAY);
    w = handIn(w, 'Philosophie', pctItems(70), T0 + DAY);
    w = handIn(w, 'Kreyòl', pctItems(70), T0 + DAY);
    expect(bacBlancReport(w, { now: T0 + 2 * DAY }).moyenne).toBeNull(); // 5 of 17
  });
  it('excluded lists Français for LET (coef 5), not for SMP (coef 2)', () => {
    expect(bacBlancReport(newSession({ id: 'l', track: 'LET', composition: LET_COMP, now: T0 }), { now: T0 }).excluded).toEqual(['Français']);
    expect(bacBlancReport(newSession({ id: 's', track: 'SMP', composition: SMP_COMP, now: T0 }), { now: T0 }).excluded).toEqual([]);
  });
  it('rows: coefficient order, states, coverage only when < 100 %', () => {
    let s = newSession({ id: 's1', track: 'SMP', composition: SMP_COMP, now: T0 });
    s = handIn(s, 'Mathématiques', pctItems(70), T0 + DAY);
    s = handIn(s, 'Philosophie', [item('correct', 40, 62, { ai: true }), item('manual', 0, 38)], T0 + DAY);
    s = handIn(s, 'Anglais', [item('correct', 20, 31), item('manual', 0, 69)], T0 + DAY);
    s = updatePaper(s, 'Physique', (p) => startPaper(p, T0 + 2 * DAY), T0 + 2 * DAY);
    s = updatePaper(s, 'Kreyòl', (p) => ({ ...p, abandonedAtMs: T0 + DAY }), T0 + DAY);
    const r = bacBlancReport(s, { now: T0 + 2 * DAY + 60_000 });
    const by = Object.fromEntries(r.rows.map((x) => [x.subject, x]));
    expect(r.rows.map((x) => x.subject)).toEqual(['Mathématiques', 'Physique', 'Chimie', 'Anglais', 'Français', 'Philosophie', 'Art & Musique', 'Kreyòl']);
    expect(by['Mathématiques']).toMatchObject({ state: 'done', note20: 14, coverage: null, usedMs: 60 * 60_000 });
    expect(by['Philosophie']).toMatchObject({ state: 'done', note20: 13, coverage: { marked: 62, available: 100 }, aiPoints: 62 });
    expect(by['Anglais']).toMatchObject({ state: 'unmarked', note20: null, coverage: { marked: 31, available: 100 } });
    expect(by['Physique']).toMatchObject({ state: 'running', remainingMs: 179 * 60_000 });
    expect(by['Chimie'].state).toBe('todo');
    expect(by['Kreyòl'].state).toBe('abandoned');
    expect(by['Français'].state).toBe('noPaper');
  });
  it('pending AI items hold the subject out for 24 h, then it is scored on what is marked', () => {
    let s = newSession({ id: 's1', track: 'SMP', composition: SMP_COMP, now: T0 });
    s = handIn(s, 'Philosophie', [item('correct', 30, 40), item('ungraded', 0, 60, { ai: true })], T0 + DAY);
    expect(bacBlancReport(s, { now: T0 + DAY + 1000 }).rows.find((x) => x.subject === 'Philosophie')?.state).toBe('pending');
    const late = bacBlancReport(s, { now: T0 + DAY + PENDING_GRACE_MS + 1 }).rows.find((x) => x.subject === 'Philosophie');
    expect(late?.state).toBe('unmarked'); // 40 of 100 marked < 50 %
  });
  it('delta only when both sessions noted the subject; focus ranked by points lost', () => {
    let a = newSession({ id: 'a', track: 'SMP', composition: SMP_COMP, now: T0 });
    a = handIn(a, 'Mathématiques', pctItems(50), T0 + DAY);
    a = closeSession(a, T0 + 8 * DAY);
    let b = newSession({ id: 'b', track: 'SMP', composition: SMP_COMP, now: T0 + 10 * DAY });
    b = handIn(b, 'Mathématiques', pctItems(70), T0 + 11 * DAY);
    b = handIn(b, 'Physique', pctItems(40), T0 + 11 * DAY);
    const r = bacBlancReport(b, { now: T0 + 12 * DAY, prior: a });
    expect(r.rows.find((x) => x.subject === 'Mathématiques')?.delta).toBe(4); // 14 − 10
    expect(r.rows.find((x) => x.subject === 'Physique')?.delta).toBeNull();
    expect(priorSessionOf(b, [a, b], T0 + 12 * DAY)?.id).toBe('a');
  });
});

describe('focusChapters', () => {
  const titles: Record<string, string> = { A: 'Suites', B: 'Oxydoréduction', C: 'Mécanique', D: 'Optique' };
  const titleOf = (id: string) => titles[id] ?? null;
  const p = (items: ItemMark[]): SessionPaper => ({ subject: 'Mathématiques', examId: 'x', year: 2024, minutes: 180, points: 100, coef: 5, updatedAtMs: 0, handedInAtMs: T0, snapshot: { submittedAtMs: T0, items } });
  it('ranks by points lost, keeps thresholds, drops untitled / pending / manual', () => {
    const out = focusChapters([p([
      item('incorrect', 0, 12, { chapters: ['A'] }),
      item('partial', 1, 10, { chapters: ['B'] }),
      item('unanswered', 0, 3, { chapters: ['C'] }), // 1 question, 3 pts: below both thresholds
      item('incorrect', 0, 2, { chapters: ['D'] }),
      item('incorrect', 0, 2, { chapters: ['D'] }), // 2 questions: qualifies with 4 pts
      item('incorrect', 0, 20, { chapters: ['Z'] }), // untitled
      item('ungraded', 0, 30, { chapters: ['A'], ai: true }), // pending
      item('manual', 0, 30, { chapters: ['B'] }),
    ])], titleOf);
    expect(out).toEqual([
      { chapterId: 'A', title: 'Suites', lost: 12, subject: 'Mathématiques' },
      { chapterId: 'B', title: 'Oxydoréduction', lost: 9, subject: 'Mathématiques' },
      { chapterId: 'D', title: 'Optique', lost: 4, subject: 'Mathématiques' },
    ]);
  });
});

describe('sessionStatus / view', () => {
  it('open → closed when every paper is over, or the window ended with nothing running', () => {
    let s = newSession({ id: 's', track: 'LET', composition: LET_COMP, now: T0 });
    expect(sessionStatus(s, T0)).toBe('open');
    expect(sessionStatus(s, T0 + 7 * DAY)).toBe('closed');
    const running = updatePaper(s, 'Philosophie', (p) => startPaper(p, T0 + 7 * DAY - 60_000), T0 + 7 * DAY - 60_000);
    expect(sessionStatus(running, T0 + 7 * DAY)).toBe('open'); // its own deadline still applies
    for (const sub of ['Philosophie', 'Anglais', 'Histoire-Géo']) s = handIn(s, sub, pctItems(50), T0 + DAY);
    expect(sessionStatus(s, T0 + DAY + 1)).toBe('closed');
  });
  it('expired papers are found for the hand-in on open', () => {
    const s = updatePaper(newSession({ id: 's', track: 'LET', composition: LET_COMP, now: T0 }), 'Anglais', (p) => startPaper(p, T0), T0);
    expect(expiredPapers(s, T0 + 179 * 60_000)).toHaveLength(0);
    expect(expiredPapers(s, T0 + 180 * 60_000).map((p) => p.subject)).toEqual(['Anglais']);
  });
  it('no session: composition rows, count hero, start the first subject', () => {
    const v = bacBlancView({ session: null, composition: SMP_COMP, guest: false, track: 'SMP', now: T0 });
    expect(v.mode).toBe('none');
    expect(v.hero).toEqual({ kind: 'count', done: 0, total: 6 });
    expect(v.next).toEqual({ action: 'start', subject: 'Mathématiques', minutes: 180 });
    expect(v.papers.filter((p) => p.state === 'noPaper').map((p) => p.subject)).toEqual(['Français', 'Art & Musique']);
  });
  it('guest: signIn', () => {
    expect(bacBlancView({ session: null, composition: SMP_COMP, guest: true, track: 'SMP', now: T0 }).next.action).toBe('signIn');
  });
  it('open: resume the running paper, else the next in coefficient order', () => {
    let s = newSession({ id: 's', track: 'SMP', composition: SMP_COMP, now: T0 });
    s = handIn(s, 'Mathématiques', pctItems(70), T0 + 3600_000);
    let v = bacBlancView({ session: s, sessions: [s], composition: null, guest: false, track: 'SMP', now: T0 + 2 * 3600_000 });
    expect(v.mode).toBe('open');
    expect(v.next).toEqual({ action: 'start', subject: 'Physique', minutes: 180 });
    expect(v.hero).toEqual({ kind: 'count', done: 1, total: 6 });
    expect(v.windowDaysLeft).toBe(7);
    s = updatePaper(s, 'Chimie', (p) => startPaper(p, T0 + 2 * 3600_000), T0 + 2 * 3600_000);
    v = bacBlancView({ session: s, sessions: [s], composition: null, guest: false, track: 'SMP', now: T0 + 3 * 3600_000 });
    expect(v.next).toMatchObject({ action: 'resume', subject: 'Chimie', remainingMs: 120 * 60_000 });
  });
  it('report: moyenne hero with AI points, target, delta; mistakes action', () => {
    let a = newSession({ id: 'a', track: 'SMP', composition: SMP_COMP, now: T0 });
    for (const [sub, pct] of [['Mathématiques', 50], ['Physique', 50], ['Chimie', 50]] as const) a = handIn(a, sub, pctItems(pct), T0 + DAY);
    a = closeSession(a, T0 + 8 * DAY);
    expect(a.moyenne).toBe(10);
    let b = newSession({ id: 'b', track: 'SMP', composition: SMP_COMP, now: T0 + 10 * DAY });
    b = handIn(b, 'Mathématiques', pctItems(70), T0 + 11 * DAY);
    b = handIn(b, 'Physique', pctItems(60), T0 + 11 * DAY);
    b = handIn(b, 'Chimie', [item('correct', 40, 40), item('partial', 20, 60, { ai: true })], T0 + 11 * DAY);
    for (const sub of ['Anglais', 'Philosophie', 'Kreyòl']) b = updatePaper(b, sub, (p) => ({ ...p, abandonedAtMs: T0 + 11 * DAY }), T0 + 11 * DAY);
    const v = bacBlancView({ session: b, sessions: [b, a], composition: null, guest: false, track: 'SMP', now: T0 + 12 * DAY, target20: 14 });
    expect(v.mode).toBe('report');
    // (5×14 + 4×12 + 3×12) / 12 = 12.83 → 13
    expect(v.hero).toMatchObject({ kind: 'moyenne', value: 13, target20: 14, delta: 3, noted: 3, total: 6, excluded: [], aiPoints: 60 });
    expect(v.aiPoints).toBe(60);
    expect(v.next).toEqual({ action: 'mistakes', examIds: ['e-Mathématiques', 'e-Physique', 'e-Chimie'] });
  });
  it('all papers abandoned: count hero, plan action', () => {
    let s = newSession({ id: 's', track: 'LET', composition: LET_COMP, now: T0 });
    for (const sub of ['Philosophie', 'Anglais', 'Histoire-Géo']) s = updatePaper(s, sub, (p) => ({ ...p, abandonedAtMs: T0 + 1 }), T0 + 1);
    const v = bacBlancView({ session: s, sessions: [s], composition: null, guest: false, track: 'LET', now: T0 + 2 });
    expect(v.mode).toBe('report');
    expect(v.hero).toEqual({ kind: 'count', done: 0, total: 3 });
    expect(v.next).toEqual({ action: 'plan' });
  });
});

describe('mergeSessions (two devices)', () => {
  it('newest per paper wins, both hand-ins kept', () => {
    const base = newSession({ id: 's', track: 'SMP', composition: SMP_COMP, now: T0 });
    const phone = handIn(base, 'Mathématiques', pctItems(70), T0 + 1000);
    const tablet = handIn(base, 'Physique', pctItems(40), T0 + 2000);
    const [m] = mergeSessions([phone], [tablet]);
    expect(m.papers.find((p) => p.subject === 'Mathématiques')?.handedInAtMs).toBe(T0 + 1000);
    expect(m.papers.find((p) => p.subject === 'Physique')?.handedInAtMs).toBe(T0 + 2000);
    expect(m.papers.map((p) => p.subject)).toEqual(base.papers.map((p) => p.subject));
  });
  it('the snapshot survives a retake (the session keeps its own copy)', () => {
    const s = handIn(newSession({ id: 's', track: 'SMP', composition: SMP_COMP, now: T0 }), 'Mathématiques', pctItems(70), T0 + 1000);
    const later = refreshSnapshot(s.papers[0].snapshot!, { submitted_at_ms: T0 + 99_999, results: [{ status: 'incorrect', awarded: 0, maxPoints: 70 }, { status: 'incorrect', awarded: 0, maxPoints: 30 }] });
    expect(later).toBe(s.papers[0].snapshot);
    expect(paperScore(later).note20).toBe(14);
  });
  it('keeps the newest 6 sessions; closed state survives an older copy', () => {
    const list = Array.from({ length: 8 }, (_, i) => newSession({ id: `s${i}`, track: 'SMP', composition: SMP_COMP, now: T0 + i * DAY }));
    expect(mergeSessions(list, []).map((s) => s.id)).toEqual(['s7', 's6', 's5', 's4', 's3', 's2']);
    const closed = closeSession(list[0], T0 + 9 * DAY);
    const [m] = mergeSessions([list[0]], [closed]);
    expect(m.closedAtMs).toBe(T0 + 9 * DAY);
  });
});
