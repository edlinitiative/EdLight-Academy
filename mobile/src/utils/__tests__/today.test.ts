import { resolveToday, tomorrowPreview, diagnosticMinutesLeft, type TodayInput } from '../today';
import type { DiagnosticSummary } from '../diagnosticSummary';
import { localDateKey } from '../dailyPractice';

const NOW = new Date(2026, 11, 28, 15).getTime();
const today = localDateKey(new Date(NOW));
const tomorrow = localDateKey(new Date(2026, 11, 29));

const base = (over: Partial<TodayInput> = {}): TodayInput => ({
  isAuthenticated: false,
  diagnosticLoaded: true,
  diagnosticDone: false,
  diagnosticDraft: null,
  summary: null,
  daily: { done: null, size: { count: 10, minutes: 15 } },
  todayItem: { date: today, kind: 'practice', subject: 'Physique', minutes: 15, questions: 10 },
  now: NOW,
  ...over,
});

const summary = (over: Partial<DiagnosticSummary> = {}): DiagnosticSummary => ({
  v: 1, estimate20: 11, correct: 11, total: 20, at: NOW - 60_000,
  weakest: [{ skillId: 'MATH:3', level: 'travailler', kind: 'chapter', chapterId: 'MATH:3', subject: 'Mathématiques', label: 'Nombres complexes', correct: 0, total: 2 }],
  verify: [{ skillId: 'PHYS:2', level: 'verifier', kind: 'chapter', chapterId: 'PHYS:2', subject: 'Physique', label: 'Électricité', correct: 0, total: 1 }],
  ...over,
});

describe('resolveToday', () => {
  it('waits for the guest diagnostic mark (no flash)', () => {
    expect(resolveToday(base({ diagnosticLoaded: false }))).toBeNull();
  });

  it('guest without the diagnostic: Mesurer mon niveau, Gauge, 20 questions / 25 min', () => {
    const t = resolveToday(base())!;
    expect(t).toMatchObject({ kind: 'diagnostic', label: 'Mesurer mon niveau', icon: 'gauge', meta: '20 questions / 25 min', start: { action: 'diagnostic' } });
    expect(resolveToday(base({ ht: true }))!.label).toBe('Mezire nivo mwen');
  });

  it('half-done diagnostic: Reprendre, "Q 7/20 / 18 min", opens the saved paper', () => {
    const t = resolveToday(base({ diagnosticDraft: { examId: 'custom-diagnostic-x', level: 'terminale', answered: 6, total: 20 } }))!;
    expect(t).toMatchObject({
      kind: 'diagnostic-resume', label: 'Reprendre', title: 'Mesurer mon niveau', icon: 'gauge', meta: 'Q 7/20 / 18 min',
      start: { action: 'resume', examId: 'custom-diagnostic-x', level: 'terminale' },
    });
    expect(t.accessibilityLabel).toBe('Reprendre : Mesurer mon niveau, Q 7/20 / 18 min');
    // A draft saved without its count is still a 20-question diagnostic: progress, never the verb twice.
    expect(resolveToday(base({ diagnosticDraft: { examId: 'd', level: 'terminale', answered: 6, total: 0 } }))!.meta).toBe('Q 7/20 / 18 min');
  });

  it('R14: opened but nothing answered is still "Mesurer mon niveau / 20 questions / 25 min", reopening the saved paper', () => {
    for (const isAuthenticated of [false, true]) {
      const t = resolveToday(base({ isAuthenticated, diagnosticDraft: { examId: 'custom-diagnostic-x', level: 'terminale', answered: 0, total: 20 } }))!;
      expect(t).toMatchObject({
        kind: 'diagnostic', label: 'Mesurer mon niveau', title: 'Mesurer mon niveau', icon: 'gauge', meta: '20 questions / 25 min',
        start: { action: 'resume', examId: 'custom-diagnostic-x', level: 'terminale' },
      });
      expect(t.label).not.toBe('Reprendre');
    }
    expect(resolveToday(base({ diagnosticDraft: { examId: 'd', level: 'terminale', answered: 0, total: 0 } }))!.kind).toBe('diagnostic');
    expect(resolveToday(base({ ht: true, diagnosticDraft: { examId: 'd', level: 'terminale', answered: 0, total: 20 } }))!.meta).toBe('20 kesyon / 25 min');
  });

  it('signed in: a half-done diagnostic resumes too, a finished one does not', () => {
    const d = { examId: 'd', level: 'terminale', answered: 3, total: 20 };
    expect(resolveToday(base({ isAuthenticated: true, diagnosticDraft: d }))!.kind).toBe('diagnostic-resume');
    expect(resolveToday(base({ isAuthenticated: true, diagnosticDone: true, diagnosticDraft: d }))!.kind).toBe('daily');
    // Signed in, never took it: no diagnostic gate.
    expect(resolveToday(base({ isAuthenticated: true, diagnosticLoaded: false }))!.kind).toBe('daily');
  });

  it('result day: the weakest chapter\'s set is the daily, sized like it', () => {
    const t = resolveToday(base({ diagnosticDone: true, summary: summary(), daily: { done: null, size: { count: 13, minutes: 20 } } }))!;
    expect(t).toMatchObject({
      kind: 'weak-set', label: 'Entraînement du jour', title: 'Nombres complexes', icon: 'target', meta: '13 questions / 20 min',
      start: { action: 'weak-set', chapterId: 'MATH:3', subject: 'Mathématiques', title: 'Nombres complexes', count: 13, check: false },
    });
    // The screen's relabel wins (course catalogue title).
    expect(resolveToday(base({ diagnosticDone: true, summary: summary(), weakTitle: () => 'Complexes' }))!.title).toBe('Complexes');
    // R18: the button names the action, the chapter is for the screen reader.
    expect(t.accessibilityLabel).toBe('Entraînement du jour : Nombres complexes, 13 questions / 20 min');
  });

  it('result day with only "à vérifier" chapters: the 5-question check', () => {
    const t = resolveToday(base({ diagnosticDone: true, summary: summary({ weakest: [] }) }))!;
    expect(t).toMatchObject({ kind: 'weak-set', label: 'Entraînement du jour', title: 'Électricité', meta: '5 questions / 8 min', start: { count: 5, check: true, chapterId: 'PHYS:2' } });
  });

  it('result day, set finished (daily done): Mon plan, from either tab', () => {
    const t = resolveToday(base({ diagnosticDone: true, summary: summary(), daily: { done: { correct: 8, total: 10 }, size: { count: 10, minutes: 15 } } }))!;
    expect(t).toMatchObject({ kind: 'done', label: 'Mon plan', icon: 'calendar', meta: 'Fait / 8/10', start: { action: 'plan' } });
  });

  it('the day after the result: the daily again', () => {
    const t = resolveToday(base({ diagnosticDone: true, summary: summary({ at: NOW - 24 * 3600_000 }) }))!;
    expect(t).toMatchObject({ kind: 'daily', variant: 'practice', label: 'Entraînement du jour', icon: 'target', meta: '10 questions / 15 min' });
  });

  it('result day with nothing weak: the daily', () => {
    expect(resolveToday(base({ diagnosticDone: true, summary: summary({ weakest: [], verify: [] }) }))!.kind).toBe('daily');
  });

  it('mock and Bac blanc days: FileText, hours; done once ticked', () => {
    const mock = { date: today, kind: 'mock' as const, subject: 'Chimie', minutes: 120 };
    expect(resolveToday(base({ isAuthenticated: true, todayItem: mock }))).toMatchObject({ kind: 'daily', variant: 'mock', label: 'Examen blanc', icon: 'file', meta: '2 h', start: { action: 'daily', item: mock } });
    expect(resolveToday(base({ isAuthenticated: true, todayItem: { date: today, kind: 'bacBlanc', minutes: 240 } }))).toMatchObject({ variant: 'bacBlanc', label: 'Bac blanc', meta: '4 h' });
    expect(resolveToday(base({ isAuthenticated: true, todayItem: mock, todayItemDone: true }))!.kind).toBe('done');
  });

  it('daily done: Mon plan with the score', () => {
    const t = resolveToday(base({ isAuthenticated: true, daily: { done: { correct: 7, total: 10 }, size: { count: 10, minutes: 15 } } }))!;
    expect(t).toMatchObject({ kind: 'done', meta: 'Fait / 7/10' });
  });
});

describe('diagnosticMinutesLeft', () => {
  it('25 min for 20 questions, at least 1', () => {
    expect(diagnosticMinutesLeft(0, 20)).toBe(25);
    expect(diagnosticMinutesLeft(6, 20)).toBe(18);
    expect(diagnosticMinutesLeft(20, 20)).toBe(1);
  });
});

describe('tomorrowPreview', () => {
  const skills: any = {
    'PHYS-NSIV:14': { n: 4, correct: 1, ewma: 0.3, firstAt: NOW - 1e6, lastAt: NOW - 1e5, recent: [], subject: 'Physique', chapterId: 'PHYS-NSIV:14' },
  };
  it('names the weakest chapter of tomorrow\'s subject and the set size', () => {
    const items = [
      { date: today, kind: 'practice' as const, subject: 'Chimie', minutes: 15, questions: 10 },
      { date: tomorrow, kind: 'practice' as const, subject: 'Physique', minutes: 20, questions: 13 },
    ];
    expect(tomorrowPreview({ items }, { skills, now: NOW })).toEqual({
      kind: 'practice', chapterTitle: 'Courant alternatif et circuits RLC', isChapter: true, subject: 'Physique', count: 13, minutes: 20,
    });
    // No chapter known: the subject's name.
    expect(tomorrowPreview({ items }, { skills: {}, now: NOW, subjectName: (s) => `[${s}]` })).toMatchObject({ chapterTitle: '[Physique]', isChapter: false, count: 13 });
  });
  it('mock, Bac blanc, rest', () => {
    expect(tomorrowPreview({ items: [{ date: tomorrow, kind: 'mock', subject: 'SVT', minutes: 120 }] }, { now: NOW })).toMatchObject({ kind: 'mock', chapterTitle: 'SVT', count: null });
    expect(tomorrowPreview({ items: [{ date: tomorrow, kind: 'bacBlanc', minutes: 240 }] }, { now: NOW })).toMatchObject({ kind: 'bacBlanc', chapterTitle: null });
    expect(tomorrowPreview({ items: [{ date: tomorrow, kind: 'rest', minutes: 0 }] }, { now: NOW })).toBeNull();
    expect(tomorrowPreview({ items: [] }, { now: NOW })).toBeNull();
  });
});

describe('MB2 dailyMixLabel', () => {
  const { dailyMixLabel } = require('../today') as typeof import('../today');
  it('names the lead and counts the other subjects', () => {
    expect(dailyMixLabel('Économie', ['Économie', 'Anglais', 'Mathématiques'])).toBe('Économie + 2 matières');
    expect(dailyMixLabel('Économie', ['Économie', 'Anglais'])).toBe('Économie + 1 matière');
    expect(dailyMixLabel('Économie', ['Économie'])).toBe('Économie');
    expect(dailyMixLabel('Économie', [])).toBe('Économie');
    expect(dailyMixLabel(null, ['Physique', 'Chimie'], (_f, h) => h)).toBe('Physique + 1 matyè');
    expect(dailyMixLabel(null, [])).toBe('');
    expect(dailyMixLabel('Mathématiques', ['Mathématiques', 'Physique'], undefined, (s) => s.slice(0, 4))).toBe('Math + 1 matière');
  });
});
