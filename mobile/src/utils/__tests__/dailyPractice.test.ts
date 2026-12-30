import {
  buildDailyExam, dailyExamId, localDateKey, mockReadinessBySubject, MOCK_READY, isAutoGradable, dailySkillPlan,
  quizRowAsExamQuestion, interleave, DAILY_MIX,
  DAILY_RULES_VERSION, dailyNeedsRebuild, missedPlanDays, isComebackDay, reviewStandIn, COMEBACK_COUNT, dailyCountsAsDone,
  parseSeenLog, recordSeen, seenSet, dailySeenKey, SEEN_DAYS, SEEN_CAP,
  parseBacBlancFocus, bacBlancFocusKey, BACBLANC_FOCUS_DAYS,
  recordAnswered, recentlyAnswered, answeredAt, staleDailyIndices, swapDailyQuestions, RECENT_ANSWER_DAYS,
  type DailyCandidate,
} from '../dailyPractice';
import { buildPreparation, subjectBreakdownOf } from '../examReadiness';
import { applySkillAnswer, type SkillRecord, type SkillContext, type SkillMap } from '../skills';

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 12).getTime();
const NOW = T0 + 3 * DAY;

const q = (s: string, i: number, extra: Record<string, any> = {}) => ({ number: i, type: 'multiple_choice', question: `${s} question numéro ${i} ?`, options: { a: '1', b: '2' }, correct: 'a', points: 2, ...extra });
const pool = (s: string, n: number, chapterOf?: (i: number) => string): DailyCandidate[] =>
  Array.from({ length: n }, (_, i) => ({ subject: s, q: q(s, i, chapterOf ? { chapter: chapterOf(i) } : {}), examId: `${s}-p${i % 3}` }));
const POOLS = { 'Mathématiques': pool('Mathématiques', 12), 'Physique': pool('Physique', 12), 'Chimie': pool('Chimie', 12), 'SVT': pool('SVT', 12) };
const all = (exam: any): any[] => exam.sections.flatMap((s: any) => s.questions);
const subjectOfQ = (exam: any) => exam.sections.flatMap((s: any) => s.questions.map(() => s.section_title));
const EMPTY_PLAN = dailySkillPlan({ skills: {}, lead: 'Physique', available: Object.keys(POOLS), now: NOW });
const reviewsOf = (n: number): DailyCandidate[] => pool('Mathématiques', n).map((c) => ({ ...c, q: { ...c.q, question: `Raté ${c.q.question}` } }));

type Step = { q: string; ok: boolean; at: number; ctx?: SkillContext };
const run = (steps: Step[]) => steps.reduce<SkillRecord | undefined>((r, s) => applySkillAnswer(r, { qid: s.q, correct: s.ok, at: s.at, context: s.ctx ?? 'lesson' }), undefined)!;
const weakRec = (subject: string, chapterId: string, misses = 4) => ({ ...run(Array.from({ length: misses }, (_, i) => ({ q: `${chapterId}w${i}`, ok: false, at: T0 + i, ctx: 'daily' as const }))), subject, chapterId });
const learningRec = (subject: string, chapterId: string) => ({ ...run([true, true, true, false, true].map((ok, i) => ({ q: `${chapterId}l${i}`, ok, at: T0 + i, ctx: 'daily' as const }))), subject, chapterId });
const masteredRec = (subject: string, chapterId: string, lastAt = T0 + DAY) => {
  const steps: Step[] = [];
  for (let i = 0; i < 4; i++) steps.push({ q: `${chapterId}a${i}`, ok: true, at: T0 + i * 60_000, ctx: 'daily' });
  for (let i = 0; i < 4; i++) steps.push({ q: `${chapterId}b${i}`, ok: true, at: lastAt - (3 - i) * 60_000, ctx: 'daily' });
  return { ...run(steps), subject, chapterId };
};
const chaptersOf = (c: DailyCandidate) => (c.q.chapter ? [c.q.chapter] : []);

describe('isAutoGradable (the daily only holds questions graded on the spot)', () => {
  it('choice and true/false with a key, a calculation with a final answer, a one-item blank', () => {
    expect(isAutoGradable(q('M', 1))).toBe(true);
    expect(isAutoGradable({ type: 'true_false', question: 'Vrai ou faux ?', correct: 'vrai' })).toBe(true);
    expect(isAutoGradable({ type: 'calculation', question: 'Calculer x', final_answer: '12' })).toBe(true);
    expect(isAutoGradable({ type: 'fill_blank', question: 'La capitale est ___', correct: 'Port-au-Prince' })).toBe(true);
  });
  it('never a written answer, a word list, or a question without a key', () => {
    expect(isAutoGradable({ type: 'short_answer', question: 'Expliquez…', model_answer: '…' })).toBe(false);
    expect(isAutoGradable({ type: 'fill_blank', question: 'Palabras', correct: 'casa, perro, gato, libro' })).toBe(false);
    expect(isAutoGradable({ type: 'multiple_choice', question: 'Sans clé ?' })).toBe(false);
    expect(isAutoGradable({ type: 'essay', question: 'Dissertation' })).toBe(false);
  });
});

describe('buildDailyExam: no skill data, no chapter tags (subject fallback)', () => {
  const make = (seed = 'u1:2026-12-28', reviews = reviewsOf(3), pools: any = POOLS) =>
    buildDailyExam({ pools, reviews, plan: EMPTY_PLAN, lead: 'Physique', fallback: ['Chimie', 'Mathématiques'], seed, examId: 'custom-daily-x', level: 'terminale' });

  it('10 questions: 3 due reviews, the rest from the day\'s subject', () => {
    const e = make();
    expect(all(e)).toHaveLength(10);
    expect(all(e).filter((x) => x._retry)).toHaveLength(DAILY_MIX.review);
    expect(subjectOfQ(e).filter((s: string) => s === 'Physique')).toHaveLength(7);
    expect(e.lead).toBe('Physique');
    expect(e.daily).toBe(true);
    expect(e.duration_minutes).toBeNull();
  });

  it('reviews interleave with the day\'s work (never all bunched)', () => {
    const subjects = subjectOfQ(make());
    for (let i = 1; i < subjects.length; i++) if (subjects[i] === 'Mathématiques') expect(subjects[i - 1]).not.toBe('Mathématiques');
  });

  it('no reviews due: the day\'s subject fills their slots', () => {
    const e = make('u1:d', []);
    expect(subjectOfQ(e).every((s: string) => s === 'Physique')).toBe(true);
    expect(all(e)).toHaveLength(10);
  });

  it('a thin day subject is topped up from the plan\'s next subjects, never repeating a question', () => {
    const e = make('u1:d', [], { ...POOLS, 'Physique': pool('Physique', 2) });
    expect(all(e)).toHaveLength(10);
    const texts = all(e).map((x) => x.question);
    expect(new Set(texts).size).toBe(texts.length);
    expect(subjectOfQ(e).filter((s: string) => s === 'Chimie').length).toBeGreaterThan(0);
  });

  it('only auto-gradable questions, even when the bank offers written ones', () => {
    const written = Array.from({ length: 12 }, (_, i) => ({ subject: 'Physique', examId: 'p', q: { type: 'short_answer', question: `Expliquez le phénomène ${i}`, model_answer: 'x' } }));
    const e = make('u1:d', [{ subject: 'SVT', examId: 'r', q: { type: 'short_answer', question: 'Raté écrit', model_answer: 'x' } }], { ...POOLS, 'Physique': [...written, ...pool('Physique', 3)] });
    expect(all(e).every((x) => isAutoGradable(x))).toBe(true);
    expect(all(e)).toHaveLength(10);
  });

  it('is deterministic per student per day and differs across days', () => {
    expect(make('u1:2026-12-28')).toEqual(make('u1:2026-12-28'));
    expect(make('u1:2026-12-29')).not.toEqual(make('u1:2026-12-28'));
  });

  it('ids are per student per day', () => {
    expect(dailyExamId('u1', '2026-12-28')).toBe(dailyExamId('u1', '2026-12-28'));
    expect(dailyExamId('u1', '2026-12-28')).not.toBe(dailyExamId('u2', '2026-12-28'));
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('buildDailyExam: from the skill model, with chapter tags', () => {
  const skills: SkillMap = {
    'PHYS:1': weakRec('Physique', 'PHYS:1', 5),
    'PHYS:2': weakRec('Physique', 'PHYS:2', 4),
    'PHYS:3': masteredRec('Physique', 'PHYS:3'),
    'CHEM:1': learningRec('Chimie', 'CHEM:1'),
    'MATH:1': masteredRec('Mathématiques', 'MATH:1', T0 + DAY / 2),
    'SVT:1': weakRec('SVT', 'SVT:1'),
  };
  const pools = {
    'Physique': pool('Physique', 18, (i) => `PHYS:${(i % 3) + 1}`),
    'Chimie': pool('Chimie', 8, () => 'CHEM:1'),
    'Mathématiques': pool('Mathématiques', 8, () => 'MATH:1'),
    'SVT': pool('SVT', 8, () => 'SVT:1'),
  };
  const plan = dailySkillPlan({ skills, lead: 'Physique', available: Object.keys(pools), now: NOW });
  const reviews = reviewsOf(5).map((c) => ({ ...c, subject: 'SVT', q: { ...c.q, chapter: 'SVT:1' } }));
  const e = buildDailyExam({ pools, reviews, plan, lead: 'Physique', fallback: ['SVT'], seed: 's', examId: 'custom-daily-y', level: 'terminale', chaptersOf });
  const qs = all(e);

  it('leaves out the diagnostic\'s "à vérifier" chapters until checked (exclude)', () => {
    const held = dailySkillPlan({ skills, lead: 'Physique', available: Object.keys(pools), now: NOW, exclude: new Set(['PHYS:1', 'CHEM:1']) });
    expect(held.weak.map((t) => t.chapterId)).toEqual(['PHYS:2']);
    expect(held.near.map((t) => t.chapterId)).not.toContain('CHEM:1');
  });

  it('plans the day\'s weakest chapters, quick wins and one maintenance check', () => {
    expect(plan.weak.map((t) => t.chapterId)).toEqual(['PHYS:1', 'PHYS:2']);
    expect(plan.near.map((t) => t.chapterId)).toEqual(['CHEM:1']);
    expect(plan.maintenance.map((t) => t.chapterId)).toEqual(['MATH:1']);
    expect([...plan.mastered.chapters].sort()).toEqual(['MATH:1', 'PHYS:3']);
  });

  it('the 3 / 4 / 2 / 1 mix', () => {
    expect(qs).toHaveLength(10);
    const by = (slot: string) => qs.filter((x) => x._slot === slot);
    expect(by('review')).toHaveLength(3);
    expect(by('weak')).toHaveLength(4);
    expect(by('weak').every((x) => ['PHYS:1', 'PHYS:2'].includes(x.chapter))).toBe(true);
    expect(by('near').every((x) => x.chapter === 'CHEM:1')).toBe(true);
    expect(by('maintenance')).toHaveLength(1);
    expect(by('maintenance')[0].chapter).toBe('MATH:1');
  });

  it('a mastered chapter only ever appears as the one maintenance item', () => {
    expect(qs.filter((x) => x.chapter === 'PHYS:3')).toHaveLength(0);
    expect(qs.filter((x) => x.chapter === 'MATH:1')).toHaveLength(1);
  });

  it('interleaved: no two neighbours on the same chapter', () => {
    for (let i = 1; i < qs.length; i++) expect(qs[i].chapter).not.toBe(qs[i - 1].chapter);
  });

  it('never fills with a mastered chapter, even when the day\'s subject runs out', () => {
    const onlyMastered = { ...pools, 'Physique': pool('Physique', 10, () => 'PHYS:3') };
    const plan2 = dailySkillPlan({ skills: { 'PHYS:3': masteredRec('Physique', 'PHYS:3') }, lead: 'Physique', available: Object.keys(onlyMastered), now: NOW });
    const e2 = buildDailyExam({ pools: onlyMastered, plan: plan2, lead: 'Physique', fallback: ['Chimie', 'SVT'], seed: 's', examId: 'x', level: 'terminale', chaptersOf });
    expect(all(e2)).toHaveLength(10);
    const m = all(e2).filter((x) => x.chapter === 'PHYS:3');
    expect(m.length).toBeLessThanOrEqual(1);
    expect(m.every((x) => x._slot === 'maintenance')).toBe(true);
  });

  it('subject fallback: a subject-level skill is never "mastered", so its subject is not skipped (R6)', () => {
    const plan3 = dailySkillPlan({ skills: { 'subj:Chimie': masteredRec('Chimie', '') }, lead: 'Physique', available: Object.keys(POOLS), now: NOW });
    expect(plan3.mastered.subjects.has('Chimie')).toBe(false);
    expect(plan3.maintenance).toEqual([]);
    const e3 = buildDailyExam({ pools: { ...POOLS, 'Physique': pool('Physique', 2) }, plan: plan3, lead: 'Physique', fallback: ['Chimie', 'SVT'], seed: 's', examId: 'x', level: 'terminale' });
    const chem = all(e3).filter((_, i) => subjectOfQ(e3)[i] === 'Chimie');
    expect(chem.length).toBeGreaterThan(0);
    expect(chem.some((x) => x._slot === 'maintenance')).toBe(false);
  });
});

describe('interleave', () => {
  it('separates neighbours that share a key when another order exists', () => {
    const out = interleave(['a', 'a', 'a', 'b', 'b', 'c'], (x) => x);
    expect(out.sort()).toEqual(['a', 'a', 'a', 'b', 'b', 'c']);
    const o2 = interleave(['a', 'a', 'a', 'b', 'b', 'c'], (x) => x);
    for (let i = 1; i < o2.length; i++) expect(o2[i]).not.toBe(o2[i - 1]);
    expect(interleave(['a', 'a'], (x) => x)).toEqual(['a', 'a']);
  });
});

describe('quizRowAsExamQuestion (Révision items join the daily)', () => {
  it('a gradable bank row becomes a letter-keyed MCQ credited to its review entry and chapter', () => {
    const x = quizRowAsExamQuestion({ id: 'c1', question: 'Unité de la force ?', options: '["Joule","Newton","Watt"]', correct_answer: 'B', subject_code: 'PHYS-NSIV', unit_no: 3 }, 'c1');
    expect(x).toMatchObject({ type: 'multiple_choice', options: { a: 'Joule', b: 'Newton', c: 'Watt' }, correct: 'b', chapter: 'PHYS-NSIV:3', _reviewFor: 'c1' });
    expect(isAutoGradable(x)).toBe(true);
  });
  it('null without a usable key', () => {
    expect(quizRowAsExamQuestion({ id: 'c2', question: 'Sans clé ?', options: '["a","b"]', correct_answer: 'Z' }, 'c2')).toBeNull();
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
      results: [{ id: 'custom-x1', level: 'terminale', subject: 'Mathématiques, Chimie', summary: { percentage: 67 }, subjectBreakdown: breakdown }],
    });
    expect(Object.fromEntries(p.rows.map((r) => [r.subject, r.pct]))).toEqual({ 'Mathématiques': 50, 'Chimie': 100 });
  });
  it('a daily set is practice, not a paper: it reaches readiness only through skills', () => {
    const p = buildPreparation({
      exam: 'bac', index: [], normalize: norm,
      results: [{ id: 'custom-daily-1', level: 'terminale', subject: 'Mathématiques', summary: { percentage: 20 }, subjectBreakdown: { 'Mathématiques': { earned: 2, total: 10, correct: 2, incorrect: 8 } } }],
    });
    expect(p.rows).toEqual([]);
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

describe('set length follows "Temps par jour"', () => {
  const { dailyCountForMinutes, dailyMix, dailyMinutesFor } = require('../dailyPractice');
  it('≈ 1.5 min a question, 10 when unset, capped', () => {
    expect([10, 15, 20, 30, 45, 60].map(dailyCountForMinutes)).toEqual([7, 10, 13, 20, 30, 30]);
    expect(dailyCountForMinutes(null)).toBe(10);
    expect(dailyCountForMinutes(undefined)).toBe(10);
    expect(dailyMinutesFor(10)).toBe(15);
    expect(dailyMinutesFor(20)).toBe(30);
  });
  it('the mix scales and always sums to the set length', () => {
    expect(dailyMix(10)).toEqual(DAILY_MIX);
    for (const n of [5, 7, 13, 20, 30]) {
      const m = dailyMix(n);
      expect(m.review + m.weak + m.near + m.maintenance).toBe(n);
    }
    expect(dailyMix(20)).toEqual({ review: 6, weak: 8, near: 4, maintenance: 2 });
  });
  it('a 7- and a 20-question day', () => {
    const big = { 'Physique': pool('Physique', 30), 'Chimie': pool('Chimie', 30), 'Mathématiques': pool('Mathématiques', 30) };
    const mk = (count: number) => buildDailyExam({ pools: big, reviews: reviewsOf(8), plan: EMPTY_PLAN, lead: 'Physique', fallback: ['Chimie'], seed: 's', examId: 'x', level: 'terminale', count });
    expect(all(mk(7))).toHaveLength(7);
    expect(all(mk(7)).filter((x) => x._retry)).toHaveLength(dailyMix(7).review);
    expect(all(mk(20))).toHaveLength(20);
    expect(all(mk(20)).filter((x) => x._retry)).toHaveLength(6);
  });
});


// ── R6 (2026-12-28) ──────────────────────────────────────────────────────────

describe('version stamp: a paper built under older rules is rebuilt', () => {
  it('stamps the built paper', () => {
    const e = buildDailyExam({ pools: POOLS, plan: EMPTY_PLAN, lead: 'Physique', seed: 's', examId: 'x', level: 'terminale' });
    expect(e.rules_version).toBe(DAILY_RULES_VERSION);
    expect(dailyNeedsRebuild(e)).toBe(false);
  });
  it('rebuilds an older or unstamped paper, unless the student started it', () => {
    const old = { sections: [{ questions: [{}] }] };
    expect(dailyNeedsRebuild(old)).toBe(true);
    expect(dailyNeedsRebuild({ ...old, rules_version: DAILY_RULES_VERSION - 1 })).toBe(true);
    expect(dailyNeedsRebuild(old, { started: true })).toBe(false);
    expect(dailyNeedsRebuild(null)).toBe(true);
  });
});

describe('comeback: "On reprend" after 2+ missed plan days', () => {
  // 2026-12-28 is a Monday; 2026-12-27 a Sunday (rest).
  it('counts missed study days back from yesterday, stepping over Sundays, stopping at a done day', () => {
    expect(missedPlanDays({ done: {}, today: '2026-12-31', start: '2026-12-20' })).toBe(9); // 30 back to 21, Sundays 27 and 20 stepped over
    expect(missedPlanDays({ done: { '2026-12-29': true }, today: '2026-12-31', start: '2026-12-20' })).toBe(1);
    expect(missedPlanDays({ done: { '2026-12-26': true }, today: '2026-12-29', start: '2026-12-20' })).toBe(1); // Mon missed, Sun rest, Sat done
  });
  it('never counts days before the plan existed', () => {
    expect(missedPlanDays({ done: {}, today: '2026-12-31', start: '2026-12-30' })).toBe(1);
    expect(missedPlanDays({ done: {}, today: '2026-12-31', start: null })).toBe(0);
    expect(missedPlanDays({ done: {}, today: '2026-12-31', start: '2026-12-31' })).toBe(0);
  });
  it('isComebackDay from 2 missed days', () => {
    expect(isComebackDay({ done: {}, today: '2026-12-30', start: '2026-12-01' })).toBe(true);
    expect(isComebackDay({ done: { '2026-12-28': true }, today: '2026-12-30', start: '2026-12-01' })).toBe(false);
  });
  it('the comeback paper is the short set, flagged', () => {
    const e = buildDailyExam({ pools: POOLS, plan: EMPTY_PLAN, lead: 'Physique', seed: 's', examId: 'x', level: 'terminale', comeback: true, title: 'On reprend' });
    expect(all(e)).toHaveLength(COMEBACK_COUNT);
    expect(e.comeback).toBe(true);
    expect(e.exam_title).toBe('On reprend');
    const normal = buildDailyExam({ pools: POOLS, plan: EMPTY_PLAN, lead: 'Physique', seed: 's', examId: 'x', level: 'terminale' });
    expect(normal.comeback).toBeUndefined();
  });
});

describe('reviewStandIn: from the 3-day return on, a question like the missed one', () => {
  const missed: DailyCandidate = { subject: 'Physique', examId: 'P1', q: { type: 'multiple_choice', question: 'Raté: la loi d Ohm ?', options: { a: '1', b: '2', c: '3' }, correct: 'a', chapter: 'PHYS:3' } };
  const sameChapter: DailyCandidate = { subject: 'Physique', examId: 'P2', q: { type: 'multiple_choice', question: 'Autre question sur Ohm ?', options: { a: '1', b: '2', c: '3' }, correct: 'b', chapter: 'PHYS:3' } };
  const DAYMS = 86_400_000;
  it('serves the question itself on the first rungs', () => {
    const c = reviewStandIn({ id: 'ex:1', entry: { missedAt: 1 }, original: missed, pool: [sameChapter], seed: 's' });
    expect(c).toBe(missed);
    const c1 = reviewStandIn({ id: 'ex:1', entry: { missedAt: 1, correctAt: 2, step: 1 }, original: missed, pool: [sameChapter], seed: 's' });
    expect(c1).toBe(missed);
  });
  it('from step 2 serves a sibling credited to the missed question', () => {
    const c = reviewStandIn({ id: 'ex:1', entry: { missedAt: 1, correctAt: 2 + DAYMS, step: 2 }, original: missed, pool: [missed, sameChapter], seed: 's' });
    expect(c.q.question).toBe(sameChapter.q.question);
    expect(c.q._reviewFor).toBe('ex:1');
  });
  it('falls back to the original when nothing is like it', () => {
    const c = reviewStandIn({ id: 'ex:1', entry: { missedAt: 1, correctAt: 2, step: 3 }, original: missed, pool: [missed], seed: 's' });
    expect(c).toBe(missed);
  });
});

describe('dailyCountsAsDone: half the questions really answered', () => {
  it('ticks the plan day from half on', () => {
    expect(dailyCountsAsDone(5, 10)).toBe(true);
    expect(dailyCountsAsDone(4, 10)).toBe(false);
    expect(dailyCountsAsDone(3, 5)).toBe(true);
    expect(dailyCountsAsDone(2, 5)).toBe(false);
    expect(dailyCountsAsDone(0, 10)).toBe(false);
    expect(dailyCountsAsDone(0, 0)).toBe(false);
  });
});

describe('R14 decision 1: the daily opens with the "à vérifier" checks', () => {
  const { buildDiagnosticSummary, pendingVerifyChapters, pendingVerifyTargets, promotedVerifyTargets } = require('../diagnosticSummary');
  const AT = T0;
  const chPools = {
    'Mathématiques': pool('Mathématiques', 12, (i) => `MATH:${i % 4}`),
    'Physique': pool('Physique', 12, (i) => `PHYS:${i % 3}`),
    'Chimie': pool('Chimie', 12, (i) => `CHIM:${i % 3}`),
  };
  // Diagnostic: one miss in PHYS:2 and in CHIM:1 (à vérifier), two in MATH:0 (à travailler).
  const summary = buildDiagnosticSummary({
    rows: [
      { index: 0, correct: false, subject: 'Physique', chapters: ['PHYS:2'] },
      { index: 1, correct: false, subject: 'Chimie', chapters: ['CHIM:1'] },
      { index: 2, correct: true, subject: 'Chimie', chapters: ['CHIM:1'] },
      { index: 3, correct: false, subject: 'Mathématiques', chapters: ['MATH:0'] },
      { index: 4, correct: false, subject: 'Mathématiques', chapters: ['MATH:0'] },
    ],
    correct: 1, total: 20, labelOf: (id: string) => id, at: AT,
  });
  const diag = (subject: string, chapterId: string, ok: boolean) => ({ ...run([{ q: `${chapterId}-d`, ok, at: AT, ctx: 'diagnostic' }]), subject, chapterId });
  const day1Skills: SkillMap = {
    'PHYS:2': diag('Physique', 'PHYS:2', false),
    'CHIM:1': { ...run([{ q: 'c-d1', ok: false, at: AT, ctx: 'diagnostic' }, { q: 'c-d2', ok: true, at: AT, ctx: 'diagnostic' }]), subject: 'Chimie', chapterId: 'CHIM:1' },
    'MATH:0': { ...run([{ q: 'm-d1', ok: false, at: AT, ctx: 'diagnostic' }, { q: 'm-d2', ok: false, at: AT, ctx: 'diagnostic' }]), subject: 'Mathématiques', chapterId: 'MATH:0' },
  };
  const planFor = (skills: SkillMap, lead = 'Mathématiques', count = 10) => dailySkillPlan({
    skills, lead, available: Object.keys(chPools), now: NOW, count,
    exclude: pendingVerifyChapters(summary, skills),
    checks: pendingVerifyTargets(summary, skills),
    promoted: promotedVerifyTargets(summary, skills, (x: string) => x, NOW),
  });
  const build = (plan: any, count = 10) => buildDailyExam({ pools: chPools, plan, lead: 'Mathématiques', fallback: ['Physique', 'Chimie'], seed: 'u:d', examId: 'x', level: 'terminale', chaptersOf, count });

  it('day 1: up to 2 check questions of the pending chapters, 2nd and 4th, each of that very chapter', () => {
    const plan = planFor(day1Skills);
    expect(plan.check).toEqual([{ subject: 'Physique', chapterId: 'PHYS:2' }, { subject: 'Chimie', chapterId: 'CHIM:1' }]);
    // Pending chapters stay out of the other slots.
    expect([...plan.weak, ...plan.near, ...plan.maintenance].some((t) => t.chapterId === 'PHYS:2' || t.chapterId === 'CHIM:1')).toBe(false);
    const e = build(plan);
    const qs = all(e);
    expect(qs).toHaveLength(10);
    expect([qs[1], qs[3]].map((x) => [x._slot, x.chapter])).toEqual([['check', 'PHYS:2'], ['check', 'CHIM:1']]);
    expect(qs[0]._slot).not.toBe('check');
    expect(qs[2]._slot).not.toBe('check');
    expect(qs.filter((x) => x._slot === 'check')).toHaveLength(2);
    expect(e.rules_version).toBe(DAILY_RULES_VERSION);
  });

  it('at most DAILY_CHECK_MAX, a 5-question set still holds 5', () => {
    const { DAILY_CHECK_MAX } = require('../dailyPractice');
    expect(DAILY_CHECK_MAX).toBe(2);
    const e = build(planFor(day1Skills, 'Mathématiques', 5), 5);
    expect(all(e)).toHaveLength(5);
    expect(all(e).map((x) => x._slot === 'check')).toEqual([false, true, false, true, false]);
  });

  it('a check with no question of its chapter in the pools is skipped (no stand-in)', () => {
    const plan = { ...planFor(day1Skills), check: [{ subject: 'Physique', chapterId: 'PHYS:99' }] };
    const qs = all(build(plan));
    expect(qs.some((x) => x._slot === 'check')).toBe(false);
    expect(qs).toHaveLength(10);
  });

  it('day 2: right check cleared (gone), wrong check promoted to the weak slots, whatever the day\'s subject', () => {
    const answered = (rec: any, ok: boolean, q: string) => applySkillAnswer(rec, { qid: q, correct: ok, at: AT + DAY, context: 'daily' });
    const day2: SkillMap = {
      ...day1Skills,
      'PHYS:2': { ...answered(day1Skills['PHYS:2'], false, 'p-check'), subject: 'Physique', chapterId: 'PHYS:2' },
      'CHIM:1': { ...answered(day1Skills['CHIM:1'], true, 'c-check'), subject: 'Chimie', chapterId: 'CHIM:1' },
    };
    const plan = planFor(day2);
    expect(plan.check).toEqual([]);
    expect(plan.weak[0]).toEqual({ subject: 'Physique', chapterId: 'PHYS:2' });
    expect(plan.weak.some((t) => t.chapterId === 'CHIM:1')).toBe(false);
    const qs = all(build(plan));
    expect(qs.some((x) => x._slot === 'check')).toBe(false);
    expect(qs.some((x) => x._slot === 'weak' && x.chapter === 'PHYS:2')).toBe(true);
    expect(qs.some((x) => x.chapter === 'CHIM:1' && x._slot === 'weak')).toBe(false);
  });

  it('no diagnostic: no checks, the plan as before', () => {
    const plan = dailySkillPlan({ skills: {}, lead: 'Physique', available: Object.keys(POOLS), now: NOW });
    expect(plan.check).toEqual([]);
  });
});

describe('fresh questions first: the 14-day seen log (R16 decision 3)', () => {
  const { questionKey } = require('../similarQuestions');
  const ids = (exam: any) => all(exam).map((x) => questionKey(x));
  const mk = (seen?: Set<string>, pools: any = POOLS) =>
    buildDailyExam({ pools, plan: EMPTY_PLAN, lead: 'Physique', fallback: ['Chimie'], seed: 'u:d1', examId: 'x', level: 'terminale', seen });

  it('avoids questions served in the last 14 days when the pool has others', () => {
    const big = { ...POOLS, 'Physique': pool('Physique', 25) };
    const day1 = mk(undefined, big);
    const seen = seenSet(recordSeen({}, day1, NOW), NOW);
    expect(seen.size).toBe(10);
    const day2 = mk(seen, big);
    expect(all(day2)).toHaveLength(10);
    expect(ids(day2).filter((k) => seen.has(k))).toEqual([]);
  });

  it('never shrinks the set: seen questions are used when nothing fresh is left', () => {
    const small = { 'Physique': pool('Physique', 6), 'Chimie': pool('Chimie', 4) };
    const day1 = mk(undefined, small);
    expect(all(day1)).toHaveLength(10);
    const day2 = mk(seenSet(recordSeen({}, day1, NOW), NOW), small);
    expect(all(day2)).toHaveLength(10);
  });

  it('the log forgets after 14 days, is capped, per student, and survives bad storage', () => {
    const log = recordSeen({ old: NOW - (SEEN_DAYS + 1) * DAY, recent: NOW - DAY }, mk(), NOW);
    expect(log.old).toBeUndefined();
    expect(log.recent).toBe(NOW - DAY);
    expect(parseSeenLog(JSON.stringify(log), NOW + (SEEN_DAYS + 1) * DAY)).toEqual({});
    expect(parseSeenLog('not json', NOW)).toEqual({});
    expect(parseSeenLog(null, NOW)).toEqual({});
    const big: Record<string, number> = {};
    for (let i = 0; i < SEEN_CAP + 50; i++) big[`q${i}`] = NOW - i;
    expect(Object.keys(parseSeenLog(JSON.stringify(big), NOW))).toHaveLength(SEEN_CAP);
    expect(parseSeenLog(JSON.stringify(big), NOW).q0).toBe(NOW);
    expect(dailySeenKey('u1')).not.toBe(dailySeenKey(null));
  });
});

describe('one answer log for every practice set (R24)', () => {
  const { questionKey } = require('../similarQuestions');
  const ids = (exam: any) => all(exam).map((x) => questionKey(x));
  const HOUR = 3_600_000;

  it('rules version 15 (shared statements carried): papers built before rebuild when untouched', () => {
    expect(DAILY_RULES_VERSION).toBe(15);
    expect(dailyNeedsRebuild({ sections: [{ questions: [{}] }], rules_version: 10 })).toBe(true);
    expect(dailyNeedsRebuild({ sections: [{ questions: [{}] }], rules_version: 10 }, { started: true })).toBe(false);
  });

  it('answers are kept apart from served ids, both count as seen, only the last 2 days are recent', () => {
    let log = recordSeen({}, { sections: [{ questions: [q('Physique', 1)] }] }, NOW - 5 * DAY);
    log = recordAnswered(log, ['k-old'], NOW - (RECENT_ANSWER_DAYS + 1) * DAY);
    log = recordAnswered(log, ['k-new', ''], NOW - HOUR);
    expect(answeredAt(log, 'k-new')).toBe(NOW - HOUR);
    expect(answeredAt(log, 'nope')).toBeNull();
    expect([...recentlyAnswered(log, NOW)]).toEqual(['k-new']);
    expect(recentlyAnswered(log, NOW, NOW).size).toBe(0); // nothing answered after `since`
    const seen = seenSet(log, NOW);
    expect(seen.has('k-new') && seen.has('k-old') && seen.has(questionKey(q('Physique', 1)))).toBe(true);
    expect([...seen].some((k) => k.startsWith('a|'))).toBe(false);
    // Survives a round trip through storage.
    expect(parseSeenLog(JSON.stringify(log), NOW)).toEqual(log);
  });

  it('the build serves a question answered in the last 2 days only when nothing else fits', () => {
    const mk = (recent?: Set<string>, pools: any = POOLS) =>
      buildDailyExam({ pools, plan: EMPTY_PLAN, lead: 'Physique', fallback: ['Chimie'], seed: 'u:d1', examId: 'x', level: 'terminale', recent });
    const big = { ...POOLS, 'Physique': pool('Physique', 25) };
    const first = mk(undefined, big);
    const recent = new Set(ids(first).slice(0, 4));
    const again = mk(recent, big);
    expect(all(again)).toHaveLength(10);
    expect(ids(again).filter((k) => recent.has(k))).toEqual([]);
    // A tiny pool still fills the set (never shrinks).
    const small = { 'Physique': pool('Physique', 6), 'Chimie': pool('Chimie', 4) };
    expect(all(mk(new Set(ids(mk(undefined, small))), small))).toHaveLength(10);
  });

  it('a due review answered elsewhere today gets a question like it, whatever its step', () => {
    const missed: DailyCandidate = { subject: 'Physique', examId: 'P1', q: { type: 'multiple_choice', question: 'Raté: la loi d Ohm ?', options: { a: '1', b: '2', c: '3' }, correct: 'a', chapter: 'PHYS:3' } };
    const sib: DailyCandidate = { subject: 'Physique', examId: 'P2', q: { type: 'multiple_choice', question: 'Autre question sur Ohm ?', options: { a: '1', b: '2', c: '3' }, correct: 'b', chapter: 'PHYS:3' } };
    expect(reviewStandIn({ id: 'ex:1', entry: { missedAt: 1 }, original: missed, pool: [sib], seed: 's' })).toBe(missed);
    const c = reviewStandIn({ id: 'ex:1', entry: { missedAt: 1 }, original: missed, pool: [sib], seed: 's', force: true });
    expect(c.q.question).toBe(sib.q.question);
    expect(c.q._reviewFor).toBe('ex:1');
  });

  it('a built daily swaps, in place, the open questions answered in another set since it was built', () => {
    const paper = { sections: [
      { section_title: 'Physique', questions: [q('Physique', 1), q('Physique', 2), q('Physique', 3)] },
      { section_title: 'Chimie', questions: [q('Chimie', 1)] },
    ] };
    const k = (x: any) => questionKey(x);
    const builtAt = NOW - 3 * HOUR;
    let log = recordAnswered({}, [k(q('Physique', 2)), k(q('Chimie', 1))], NOW - HOUR);
    log = recordAnswered(log, [k(q('Physique', 3))], NOW - 5 * HOUR); // before the paper: kept
    // Index 1 was answered in the paper itself: kept.
    expect(staleDailyIndices(paper, log, { now: NOW, builtAt, answeredHere: new Set([1]) })).toEqual([3]);
    expect(staleDailyIndices(paper, log, { now: NOW, builtAt })).toEqual([1, 3]);
    expect(staleDailyIndices(paper, {}, { now: NOW, builtAt })).toEqual([]);

    const fresh = { sections: [
      { section_title: 'Chimie', questions: [q('Chimie', 7)] },
      { section_title: 'Physique', questions: [q('Physique', 1), q('Physique', 9)] },
    ] };
    const { paper: out, swapped } = swapDailyQuestions(paper, [1, 3], fresh, recentlyAnswered(log, NOW));
    expect(swapped).toBe(2);
    const flat = all(out);
    expect(flat).toHaveLength(4);
    // Same section first; Physique 1 is already in the paper, so Physique 9.
    expect(flat[1].question).toBe(q('Physique', 9).question);
    expect(flat[1].number).toBe(2);
    expect(flat[3].question).toBe(q('Chimie', 7).question);
    expect(flat[0]).toBe(paper.sections[0].questions[0]);
    // Nothing to swap in: the paper stays as it is.
    expect(swapDailyQuestions(paper, [1], { sections: [] }).swapped).toBe(0);
    expect(swapDailyQuestions(paper, [], fresh).paper).toBe(paper);
  });
});

// ── R26: daily composition ───────────────────────────────────────────────────
describe('R26: one chapter at most half the set, the check always runs, spread fill', () => {
  const NC = 'MATH-NSIV:1'; // Nombres complexes (weak)
  const SU = 'MATH-NSIV:3'; // Suites numériques (à vérifier)
  const chapterOfQ = (c: DailyCandidate) => (c.q.chapter ? [c.q.chapter] : []);
  const mathPool = (spec: Record<string, number>): DailyCandidate[] => Object.entries(spec).flatMap(([ch, n]) =>
    Array.from({ length: n }, (_, i) => ({ subject: 'Mathématiques', q: q('Mathématiques', 0, { question: `${ch} question ${i} ?`, chapter: ch }), examId: `m-${ch}` })));
  const planWith = (weak: string[], check: string[] = []) => ({
    check: check.map((chapterId) => ({ subject: 'Mathématiques', chapterId })),
    weak: weak.map((chapterId) => ({ subject: 'Mathématiques', chapterId })),
    near: [], maintenance: [], mastered: { chapters: new Set<string>(), subjects: new Set<string>() },
  });
  const build = (pools: Record<string, DailyCandidate[]>, plan: any, extra: Record<string, any> = {}) => buildDailyExam({
    pools, plan, lead: 'Mathématiques', fallback: ['Physique'], seed: 'u:2026-12-28', examId: 'custom-daily-r26', level: 'terminale', chaptersOf: chapterOfQ, ...extra,
  });
  const perChapter = (e: any) => all(e).reduce<Record<string, number>>((m, x) => { const k = x.chapter ?? x.chapters?.[0] ?? '-'; m[k] = (m[k] ?? 0) + 1; return m; }, {});

  it('weak = [Nombres complexes], check = [Suites]: the check is 2nd, 2+ chapters, none above 5 of 10', () => {
    const e = build({ 'Mathématiques': mathPool({ [NC]: 15, [SU]: 2, 'MATH-NSIV:2': 4, 'MATH-NSIV:4': 4 }) }, planWith([NC], [SU]));
    expect(all(e)).toHaveLength(10);
    expect(all(e)[1].chapter).toBe(SU);
    expect(all(e)[1]._slot).toBe('check');
    const counts = perChapter(e);
    expect(Object.keys(counts).length).toBeGreaterThanOrEqual(2);
    for (const n of Object.values(counts)) expect(n).toBeLessThanOrEqual(5);
  });

  it('the weak chapter keeps its weak slots; the rest spreads over other chapters before it repeats', () => {
    const e = build({ 'Mathématiques': mathPool({ [NC]: 10, 'MATH-NSIV:2': 3, 'MATH-NSIV:4': 3, 'MATH-NSIV:5': 3 }) }, planWith([NC]));
    const qs = all(e);
    expect(qs.filter((x) => x._slot === 'weak').every((x) => x.chapter === NC)).toBe(true);
    expect(qs.filter((x) => x.chapter === NC)).toHaveLength(DAILY_MIX.weak);
    const fill = qs.filter((x) => x._slot === 'fill');
    expect(fill.some((x) => x.chapter === NC)).toBe(false);
    expect(new Set(fill.map((x) => x.chapter)).size).toBe(3);
    for (let i = 1; i < qs.length; i++) expect(qs[i].chapter === NC && qs[i - 1].chapter === NC).toBe(false);
  });

  it('a weak chapter never passes half the set, even with many weak slots and reviews of it', () => {
    const reviews = mathPool({ [NC]: 3 }).map((c) => ({ ...c, q: { ...c.q, question: `R ${c.q.question}` } }));
    const e = build({ 'Mathématiques': mathPool({ [NC]: 20, 'MATH-NSIV:2': 10 }) }, planWith([NC]), { reviews, count: 14 });
    expect(all(e)).toHaveLength(14);
    expect(all(e).filter((x) => x.chapter === NC).length).toBe(7);
  });

  it('no paper question of the check chapter: a course question of that unit takes the check', () => {
    const course = [{ subject: 'Mathématiques', q: { type: 'multiple_choice', question: 'Suite arithmétique : u1 = 2, r = 3, u3 = ?', options: { a: '8', b: '6' }, correct: 'a', chapter: SU, _qid: 'qb-1' }, examId: 'quiz-bank' }];
    const e = build({ 'Mathématiques': mathPool({ [NC]: 8, 'MATH-NSIV:2': 6 }) }, planWith([NC], [SU]), { checkPools: { [SU]: course } });
    expect(all(e)[1]).toMatchObject({ _slot: 'check', chapter: SU, _qid: 'qb-1' });
    expect(e.checks_missing).toBeUndefined();
    expect(all(e)).toHaveLength(10);
  });

  it('no gradable question of the check chapter anywhere: reported (checks_missing), never a silent skip', () => {
    const e = build({ 'Mathématiques': mathPool({ [NC]: 8, 'MATH-NSIV:2': 6 }) }, planWith([NC], [SU]), { checkPools: { [SU]: [] } });
    expect(e.checks_missing).toEqual([SU]);
    expect(all(e).some((x) => x._slot === 'check')).toBe(false);
    expect(all(e)).toHaveLength(10);
  });

  it('length always equals the target, even when one chapter is all there is (the cap lifts last)', () => {
    for (const count of [5, 7, 10, 13]) {
      expect(all(build({ 'Mathématiques': mathPool({ [NC]: 30 }) }, planWith([NC]), { count }))).toHaveLength(count);
      expect(all(build({ 'Mathématiques': mathPool({ [NC]: 20, [SU]: 1 }), 'Physique': pool('Physique', 3) }, planWith([NC], [SU]), { count, reviews: reviewsOf(3) }))).toHaveLength(count);
    }
  });

  it('only mastered chapters left: still the full length (the last resort)', () => {
    const plan = { ...planWith([]), mastered: { chapters: new Set([NC]), subjects: new Set<string>() } };
    expect(all(build({ 'Mathématiques': mathPool({ [NC]: 20 }) }, plan))).toHaveLength(10);
  });

  it('a built daily holds nothing the take screen would drop as unanswerable', () => {
    const { withoutUnanswerable } = require('../gradable');
    const e = build({ 'Mathématiques': mathPool({ [NC]: 8, 'MATH-NSIV:2': 6 }), 'Physique': pool('Physique', 6) }, planWith([NC], [SU]));
    expect(withoutUnanswerable(e).keep).toBeNull();
  });
});

describe('R26: the 2-day swap replaces in place, same chapter first', () => {
  const mk = (ch: string, i: number, sec = 'Mathématiques') => ({ ...q(sec, i, { question: `${ch} n°${i} ?`, chapter: ch }) });
  const paper = { sections: [{ section_title: 'Mathématiques', questions: [mk('A', 1), mk('B', 2), mk('A', 3)] }, { section_title: 'Physique', questions: [mk('P', 4, 'Physique')] }] };
  const fresh = { sections: [{ section_title: 'Mathématiques', questions: [mk('C', 10), mk('B', 11)] }, { section_title: 'Physique', questions: [mk('P', 12, 'Physique')] }] };
  const chOf = (x: any) => (x?.chapter ? [x.chapter] : []);

  it('prefers a question of the same chapter, then the same subject', () => {
    const { paper: out, swapped } = swapDailyQuestions(paper, [1], fresh, new Set(), chOf);
    expect(swapped).toBe(1);
    expect(all(out)[1].question).toBe('B n°11 ?');
    const { paper: out2 } = swapDailyQuestions(paper, [0], fresh, new Set(), chOf);
    expect(all(out2)[0].question).toBe('C n°10 ?'); // no other A: the same subject
  });

  it('never adds or removes a question, whatever is swapped or left', () => {
    for (const idx of [[0], [1, 2], [0, 1, 2, 3], [3]]) {
      const { paper: out } = swapDailyQuestions(paper, idx, fresh, new Set(), chOf);
      expect(all(out)).toHaveLength(all(paper).length);
      expect(out.sections.map((s: any) => s.questions.length)).toEqual(paper.sections.map((s) => s.questions.length));
    }
    expect(all(swapDailyQuestions(paper, [0, 1, 2, 3], { sections: [] }, new Set(), chOf).paper)).toHaveLength(4);
  });
});

describe('R26: the done record counts answered questions only', () => {
  const { dailyDoneRecord } = require('../dailyPractice');
  it('7 right of 8 answered on a 10-question paper reads 7/8', () => {
    expect(dailyDoneRecord({ examId: 'x', correct: 7, answered: 8, size: 10, at: 1 })).toEqual({ examId: 'x', correct: 7, total: 8, size: 10, pct: 88, at: 1 });
  });
  it('nothing answered is 0/0, never 0/10', () => {
    expect(dailyDoneRecord({ examId: 'x', correct: 0, answered: 0, size: 10, at: 1 })).toMatchObject({ correct: 0, total: 0, pct: 0 });
  });
});

describe('R26: the result day\'s set is a composed daily (weakSetPlan)', () => {
  const { weakSetPlan } = require('../dailyPractice');
  const base = { check: [{ subject: 'Mathématiques', chapterId: 'MATH-NSIV:3' }], weak: [{ subject: 'Mathématiques', chapterId: 'MATH-NSIV:2' }, { subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' }], near: [], maintenance: [], mastered: { chapters: new Set(), subjects: new Set() } };
  it('the weakest chapter leads the weak slots, once', () => {
    expect(weakSetPlan(base, { subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' }).weak.map((w: any) => w.chapterId)).toEqual(['MATH-NSIV:1', 'MATH-NSIV:2']);
  });
  it('a target that is itself the pending check stays a check', () => {
    expect(weakSetPlan(base, { subject: 'Mathématiques', chapterId: 'MATH-NSIV:3' })).toBe(base);
  });
  it('composed at 10: the weakest chapter at most 5, the check in place 2', () => {
    const mk = (ch: string, n: number) => Array.from({ length: n }, (_, i) => ({ subject: 'Mathématiques', q: q('Mathématiques', 0, { question: `${ch} q${i} ?`, chapter: ch }), examId: 'p' }));
    const plan = weakSetPlan(base, { subject: 'Mathématiques', chapterId: 'MATH-NSIV:1' });
    const e = buildDailyExam({ pools: { 'Mathématiques': [...mk('MATH-NSIV:1', 12), ...mk('MATH-NSIV:3', 1), ...mk('MATH-NSIV:2', 3), ...mk('MATH-NSIV:5', 3)] }, plan, lead: 'Mathématiques', seed: 's', examId: 'x', level: 'terminale', chaptersOf: (c: DailyCandidate) => [c.q.chapter] });
    const qs = all(e);
    expect(qs).toHaveLength(10);
    expect(qs[1].chapter).toBe('MATH-NSIV:3');
    expect(qs.filter((x: any) => x.chapter === 'MATH-NSIV:1').length).toBeLessThanOrEqual(5);
    expect(qs.filter((x: any) => x.chapter === 'MATH-NSIV:1').length).toBeGreaterThanOrEqual(1);
  });
});

describe('Bac blanc focus (Mon Bac phase 2)', () => {
  const skills: SkillMap = {
    'PHYS:1': weakRec('Physique', 'PHYS:1', 5),
    'PHYS:2': weakRec('Physique', 'PHYS:2', 4),
    'MATH:1': masteredRec('Mathématiques', 'MATH:1', T0 + DAY / 2),
  };
  const pools = {
    'Physique': pool('Physique', 18, (i) => `PHYS:${(i % 2) + 1}`),
    'Chimie': pool('Chimie', 12, () => 'CHEM:9'),
    'Mathématiques': pool('Mathématiques', 8, () => 'MATH:1'),
  };
  const chaptersOf = (c: DailyCandidate) => (c.q?.chapter ? [c.q.chapter] : []);
  const rec = (at: number) => JSON.stringify({ savedAtMs: at, chapters: [{ subject: 'Chimie', chapterId: 'CHEM:9' }, { subject: 'Mathématiques', chapterId: 'MATH:1' }] });

  it('the stored record reads for 14 days, then expires', () => {
    expect(bacBlancFocusKey('u1')).toBe('edlight:bacblanc-focus:u1');
    expect(parseBacBlancFocus(rec(NOW - DAY), NOW)).toEqual([{ subject: 'Chimie', chapterId: 'CHEM:9' }, { subject: 'Mathématiques', chapterId: 'MATH:1' }]);
    expect(parseBacBlancFocus(rec(NOW - BACBLANC_FOCUS_DAYS * DAY - 1), NOW)).toEqual([]);
    expect(parseBacBlancFocus('not json', NOW)).toEqual([]);
    expect(parseBacBlancFocus(null, NOW)).toEqual([]);
  });

  it('focus chapters lead the weak slots, any subject; a mastered one is skipped', () => {
    const focus = parseBacBlancFocus(rec(NOW - DAY), NOW);
    const plan = dailySkillPlan({ skills, lead: 'Physique', available: Object.keys(pools), now: NOW, focus });
    expect(plan.weak.map((t) => t.chapterId)).toEqual(['CHEM:9', 'PHYS:1', 'PHYS:2']);
    const without = dailySkillPlan({ skills, lead: 'Physique', available: Object.keys(pools), now: NOW });
    expect(without.weak.map((t) => t.chapterId)).toEqual(['PHYS:1', 'PHYS:2']);
  });

  it('the focus chapter is served, and still holds at most half the set (R26)', () => {
    const focus = parseBacBlancFocus(rec(NOW - DAY), NOW);
    const plan = dailySkillPlan({ skills, lead: 'Physique', available: Object.keys(pools), now: NOW, focus });
    const e = buildDailyExam({ pools, plan, lead: 'Physique', fallback: ['Chimie'], seed: 'bb', examId: 'custom-daily-bb', level: 'terminale', chaptersOf });
    const qs = all(e);
    const chem = qs.filter((x: any) => x.chapter === 'CHEM:9').length;
    expect(chem).toBeGreaterThanOrEqual(1);
    expect(chem).toBeLessThanOrEqual(5);
  });
});
