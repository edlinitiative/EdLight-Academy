import {
  dailyQuota, dailyFocus, buildDailyExam, dailyExamId, localDateKey, missedFromResult, mockReadinessBySubject, MOCK_READY,
  type DailyCandidate,
} from '../dailyPractice';
import { buildPreparation, subjectBreakdownOf } from '../examReadiness';

const q = (s: string, i: number) => ({ number: i, type: 'multiple_choice', question: `${s} question numéro ${i} ?`, options: { a: '1', b: '2' }, correct: 'a', points: 2 });
const pool = (s: string, n: number): DailyCandidate[] => Array.from({ length: n }, (_, i) => ({ subject: s, q: q(s, i), examId: `${s}-p${i % 3}` }));
const POOLS = { 'Mathématiques': pool('Mathématiques', 12), 'Physique': pool('Physique', 12), 'Chimie': pool('Chimie', 12), 'SVT': pool('SVT', 12) };
const CORE = ['Mathématiques', 'Physique', 'Chimie', 'SVT'];
const count = (exam: any) => exam.sections.reduce((n: number, s: any) => n + s.questions.length, 0);
const bySubject = (exam: any) => Object.fromEntries(exam.sections.map((s: any) => [s.section_title, s.questions.length]));

describe('dailyQuota', () => {
  it('50 / 30 / 20, re-tries capped by what exists', () => {
    expect(dailyQuota(10, 9)).toEqual({ weak: 5, preferred: 3, retry: 2 });
    expect(dailyQuota(10, 1)).toEqual({ weak: 5, preferred: 4, retry: 1 });
    expect(dailyQuota(10, 0)).toEqual({ weak: 5, preferred: 5, retry: 0 });
  });
});

describe('dailyFocus', () => {
  const available = new Set(CORE);
  it('weak = among the lowest scores; preferred = Matières, not repeating weak', () => {
    const f = dailyFocus({ scored: [['Chimie', 30], ['Physique', 40], ['Mathématiques', 90], ['SVT', 80]], favorites: ['SVT', 'Chimie'], core: CORE, available, date: '2026-12-28' });
    expect(f.weak.every((s) => ['Chimie', 'Physique', 'SVT'].includes(s))).toBe(true);
    expect(f.weak).toHaveLength(2);
    expect(f.preferred.every((s) => !f.weak.includes(s) || f.preferred.length === 0)).toBe(true);
  });
  it('no scores and no Matières: the série core', () => {
    const f = dailyFocus({ scored: [], favorites: [], core: CORE, available, date: '2026-12-28' });
    expect(f.weak.every((s) => CORE.slice(0, 3).includes(s))).toBe(true);
    expect(f.preferred.length).toBeGreaterThan(0);
  });
  it('ignores subjects with no questions', () => {
    const f = dailyFocus({ scored: [['Français', 10]], favorites: ['Français'], core: CORE, available, date: '2026-12-28' });
    expect([...f.weak, ...f.preferred]).not.toContain('Français');
  });
});

describe('buildDailyExam', () => {
  const focus = { weak: ['Chimie', 'Physique'], preferred: ['SVT'] };
  const missed = pool('Mathématiques', 3).map((c) => ({ ...c, q: { ...c.q, question: `Raté ${c.q.question}` } }));
  const make = (seed = 'u1:2026-12-28', m = missed, pools: any = POOLS) =>
    buildDailyExam({ pools, missed: m, focus, core: CORE, seed, examId: 'custom-daily-x', level: 'terminale' });

  it('10 questions in the 5 weak / 3 preferred / 2 re-try mix', () => {
    const e = make();
    expect(count(e)).toBe(10);
    const by = bySubject(e);
    expect((by['Chimie'] ?? 0) + (by['Physique'] ?? 0)).toBe(5);
    expect(by['SVT']).toBe(3);
    expect(e.sections.flatMap((s: any) => s.questions).filter((x: any) => x._retry)).toHaveLength(2);
    expect(e.daily).toBe(true);
    expect(e.duration_minutes).toBeNull();
  });

  it('is deterministic per student per day and differs across days', () => {
    expect(make('u1:2026-12-28')).toEqual(make('u1:2026-12-28'));
    expect(make('u1:2026-12-29')).not.toEqual(make('u1:2026-12-28'));
  });

  it('tops a short subject up from the other core subjects, never repeats a question', () => {
    const thin = { ...POOLS, 'Chimie': pool('Chimie', 1), 'Physique': pool('Physique', 1) };
    const e = make('u1:d', [], thin);
    expect(count(e)).toBe(10);
    const texts = e.sections.flatMap((s: any) => s.questions.map((x: any) => x.question));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('ids are per student per day', () => {
    expect(dailyExamId('u1', '2026-12-28')).toBe(dailyExamId('u1', '2026-12-28'));
    expect(dailyExamId('u1', '2026-12-28')).not.toBe(dailyExamId('u2', '2026-12-28'));
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('missedFromResult', () => {
  it('takes the wrong, standalone questions of an earlier paper', () => {
    const flat = [q('M', 1), q('M', 2), { ...q('M', 3), has_figure: true }];
    const res = [{ status: 'correct' }, { status: 'incorrect' }, { status: 'incorrect' }];
    expect(missedFromResult(flat, res, 'Mathématiques', 'p').map((c) => c.q.number)).toEqual([2]);
  });
});

describe('readiness credit for mixed papers', () => {
  const norm = (s: string) => s;
  it('credits each question to its own subject', () => {
    const breakdown = subjectBreakdownOf(
      [{ status: 'correct', awarded: 2, maxPoints: 2 }, { status: 'incorrect', awarded: 0, maxPoints: 2 }, { status: 'correct', awarded: 2, maxPoints: 2 }, { status: 'ungraded', awarded: 0, maxPoints: 2 }],
      (i) => (i < 2 ? 'Mathématiques' : 'Chimie'),
    );
    expect(breakdown).toEqual({ 'Mathématiques': { earned: 2, total: 4, correct: 1, incorrect: 1 }, 'Chimie': { earned: 2, total: 2, correct: 1, incorrect: 0 } });
    const p = buildPreparation({
      exam: 'bac', index: [], normalize: norm,
      results: [{ id: 'custom-daily-1', level: 'terminale', subject: 'Mathématiques, Chimie', summary: { percentage: 67 }, subjectBreakdown: breakdown }],
    });
    expect(Object.fromEntries(p.rows.map((r) => [r.subject, r.pct]))).toEqual({ 'Mathématiques': 50, 'Chimie': 100 });
  });
});

describe('mockReadinessBySubject (prêt pour un examen blanc)', () => {
  const norm = (s: string) => s;
  const now = new Date(2026, 11, 28).getTime();
  const daily = (daysAgo: number, correct: number, incorrect: number) => ({
    id: `custom-daily-${daysAgo}`, submitted_at_ms: now - daysAgo * 86_400_000,
    subjectBreakdown: { 'Mathématiques': { earned: correct, total: correct + incorrect, correct, incorrect } },
  });
  it('ready at ≥ 30 questions and ≥ 60 % over the last 14 days', () => {
    const r = mockReadinessBySubject([daily(1, 10, 5), daily(3, 9, 6)], norm, now);
    expect(r['Mathématiques']).toMatchObject({ questions: 30, correct: 19, ready: true });
  });
  it('not ready below 30 questions, below 60 %, or with old practice only', () => {
    expect(mockReadinessBySubject([daily(1, 10, 5)], norm, now)['Mathématiques'].ready).toBe(false);
    expect(mockReadinessBySubject([daily(1, 15, 16)], norm, now)['Mathématiques'].ready).toBe(false);
    expect(mockReadinessBySubject([daily(MOCK_READY.windowDays + 1, 30, 0)], norm, now)['Mathématiques']).toBeUndefined();
  });
  it('ignores real exam papers (only practice counts)', () => {
    expect(mockReadinessBySubject([{ id: 'ex_1', submitted_at_ms: now, subject: 'Mathématiques', summary: { correctCount: 40, incorrectCount: 0 } }], norm, now)).toEqual({});
  });
});
