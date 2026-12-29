jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import {
  resolveMyExam, scopeFilter, readinessScopeOf, standingOf, note20Of, subjectsInScope, annalesByYear,
  chapterFrequency, paperCountsInScope,
} from '../monBac';
import { shouldAutoOpenSetup, setupKey } from '../monBacSetup';
import { TRACK_COEFFICIENTS } from '../../config/trackConfig';

const BEFORE_BAC = new Date(2027, 0, 10); // 2027-01-10
const AFTER_BAC = new Date(2027, 7, 1); // 2027-08-01, session started 06-28

describe('resolveMyExam', () => {
  it('NS4 with a série: own Bac of that série, nothing missing', () => {
    const e = resolveMyExam({ grade: 'NS4', track: 'SMP', school: null, now: BEFORE_BAC });
    expect(e).toMatchObject({ kind: 'bac', own: true, level: 'terminale', catalogLevel: 'baccalaureat', track: 'SMP', school: null, missing: [] });
    expect(e.title).toEqual({ fr: 'Bac SMP', ht: 'Bak SMP' });
  });
  it('NS4 without a série (or a non-série track): Bac, asks the filière', () => {
    for (const track of [null, 'PREFAC', 'xyz']) {
      const e = resolveMyExam({ grade: 'NS4', track, school: null, now: BEFORE_BAC });
      expect(e).toMatchObject({ kind: 'bac', own: true, track: null, missing: ['track'] });
      expect(e.title).toEqual({ fr: 'Bac', ht: 'Bak' });
    }
  });
  it('ARTS reads "Arts" in the title', () => {
    expect(resolveMyExam({ grade: 'NS4', track: 'arts', school: null, now: BEFORE_BAC }).title.fr).toBe('Bac Arts');
  });
  it('NS4 before the Bac keeps the Bac even with a school', () => {
    expect(resolveMyExam({ grade: 'NS4', track: 'SVT', school: 'FMP', now: BEFORE_BAC }).kind).toBe('bac');
  });
  it('NS4 after the Bac session with a school: that concours', () => {
    const e = resolveMyExam({ grade: 'NS4', track: 'SVT', school: 'FMP', now: AFTER_BAC });
    expect(e).toMatchObject({ kind: 'concours', own: true, level: 'university', catalogLevel: 'universite', school: 'FMP', missing: [] });
    expect(e.title).toEqual({ fr: 'Concours FMP', ht: 'Konkou FMP' });
  });
  it('NS4 after the Bac session without a school stays on the Bac', () => {
    expect(resolveMyExam({ grade: 'NS4', track: 'SVT', school: null, now: AFTER_BAC }).kind).toBe('bac');
  });
  it('9e: own 9ᵉ AF', () => {
    const e = resolveMyExam({ grade: '9e', track: 'SMP', school: 'FMP' });
    expect(e).toMatchObject({ kind: '9e', own: true, level: '9e', catalogLevel: '9eme_af', track: null, school: null, missing: [] });
    expect(e.title).toEqual({ fr: '9ᵉ AF', ht: '9yèm AF' });
  });
  it('POSTBAC with / without a school', () => {
    expect(resolveMyExam({ grade: 'POSTBAC', track: null, school: 'INAGHEI' })).toMatchObject({
      kind: 'concours', own: true, school: 'INAGHEI', missing: [], title: { fr: 'Concours INAGHEI', ht: 'Konkou INAGHEI' },
    });
    const none = resolveMyExam({ grade: 'POSTBAC', track: null, school: 'all' });
    expect(none).toMatchObject({ kind: 'concours', school: null, missing: ['school'], title: { fr: 'Concours', ht: 'Konkou' } });
  });
  it('a school key uses its short name', () => {
    expect(resolveMyExam({ grade: 'POSTBAC', track: null, school: 'MSPP' }).title.fr).toBe('Concours Infirmières');
  });
  it('NS1–NS3: Bac light (série kept when set)', () => {
    for (const g of ['NS1', 'NS2', 'NS3']) {
      expect(resolveMyExam({ grade: g, track: 'SES', school: null })).toMatchObject({ kind: 'bac', own: false, track: 'SES', missing: [] });
    }
  });
  it('7e / 8e: 9ᵉ AF light', () => {
    for (const g of ['7e', '8e']) expect(resolveMyExam({ grade: g, track: null, school: null })).toMatchObject({ kind: '9e', own: false, missing: [] });
  });
  it('no grade: Bac light, asks the class', () => {
    for (const g of [null, undefined, '', 'zz']) {
      expect(resolveMyExam({ grade: g as any, track: null, school: null })).toMatchObject({ kind: 'bac', own: false, missing: ['grade'] });
    }
  });
});

const INDEX = [
  { exam_id: 'smp-math-22', level: 'baccalaureat', subject: 'Mathématiques', year: '2022', tracks: ['SMP', 'SVT'] },
  { exam_id: 'all-hist-22', level: 'baccalaureat', subject: 'Histoire-Géo', year: '2022', tracks: ['ALL'] },
  { exam_id: 'ses-eco-23', level: 'baccalaureat', subject: 'Économie', year: '2023', tracks: ['SES'] },
  { exam_id: 'smp-phys-25', level: 'baccalaureat', subject: 'Physique', year: '2025', tracks: ['SMP'] },
  { exam_id: 'smp-phys-mod', level: 'baccalaureat', subject: 'Physique', year: 'modèle', tracks: ['SMP'] },
  { exam_id: 'smp-math-hidden', level: 'baccalaureat', subject: 'Mathématiques', year: '2024', tracks: ['SMP'], hidden: true },
  { exam_id: 'n-math-21', level: '9eme_af', subject: 'Mathématiques', year: '2021' },
  { exam_id: 'u-fmp-1', level: 'universite', subject: 'SVT', year: '2020', school: 'Faculté de Médecine et de Pharmacie' },
  { exam_id: 'u-fmp-2', level: 'universite', subject: 'Chimie', year: '2021', school: 'FMP' },
  { exam_id: 'u-inag', level: 'universite', subject: 'Mathématiques', year: '2021', school: 'INAGHEI' },
];
const ids = (f: (e: any) => boolean) => INDEX.filter(f).map((e) => e.exam_id);

describe('scopeFilter', () => {
  it('Bac SMP keeps the SMP and ALL papers, drops SES-only, other levels and hidden ones', () => {
    expect(ids(scopeFilter({ kind: 'bac', track: 'SMP', school: null }))).toEqual(['smp-math-22', 'all-hist-22', 'smp-phys-25', 'smp-phys-mod']);
  });
  it('Bac without a série keeps every listed Bac paper', () => {
    expect(ids(scopeFilter({ kind: 'bac', track: null, school: null }))).toEqual(['smp-math-22', 'all-hist-22', 'ses-eco-23', 'smp-phys-25', 'smp-phys-mod']);
  });
  it('concours FMP keeps only FMP papers (any spelling); no school keeps every université paper', () => {
    expect(ids(scopeFilter({ kind: 'concours', track: null, school: 'FMP' }))).toEqual(['u-fmp-1', 'u-fmp-2']);
    expect(ids(scopeFilter({ kind: 'concours', track: null, school: null }))).toEqual(['u-fmp-1', 'u-fmp-2', 'u-inag']);
  });
  it('9e keeps 9e papers only', () => {
    expect(ids(scopeFilter({ kind: '9e', track: null, school: null }))).toEqual(['n-math-21']);
  });
  it('readinessScopeOf narrows only the concours of a school', () => {
    const bac = readinessScopeOf({ kind: 'bac', school: null });
    expect(bac.levelRe).toBeUndefined();
    expect(bac.inScope).toBeUndefined();
    const s = readinessScopeOf({ kind: 'concours', school: 'FMP' });
    expect(s.inScope!(INDEX[7])).toBe(true);
    expect(s.inScope!(INDEX[9])).toBe(false);
  });
  it('readinessScopeOf counts only the skills of the exam level', () => {
    const nine = readinessScopeOf({ kind: '9e', school: null }).skillIn!;
    const bac = readinessScopeOf({ kind: 'bac', school: null }).skillIn!;
    // "ang.comprehension" is a Bac (terminale) chapter, "ang.communication" a 9e one.
    expect(nine('ang.comprehension', {})).toBe(false);
    expect(nine('ang.communication', {})).toBe(true);
    expect(bac('ang.comprehension', {})).toBe(true);
    expect(bac('ang.communication', {})).toBe(false);
    // A subject skill has no level: the Bac only.
    expect(nine('subj:Anglais', {})).toBe(false);
    expect(bac('subj:Anglais', {})).toBe(true);
  });
});

describe('standingOf', () => {
  const NOW = new Date(2027, 0, 10).getTime();
  const recent = NOW - 3 * 86_400_000;
  const SMP = TRACK_COEFFICIENTS.SMP as Record<string, number>;
  // Papers in scope for SMP subjects except Français (no Bac Français paper).
  const papers: Record<string, number> = Object.fromEntries(Object.keys(SMP).filter((s) => s !== 'Français').map((s) => [s, 5]));
  // Σ coef with papers = 26 − 2 (Français) = 24; 60 % = 14.4.
  const rows = [
    { subject: 'Mathématiques', pct: 60, questions: 20, lastAt: recent }, // 5
    { subject: 'Physique', pct: 50, questions: 15, lastAt: recent }, // 4
    { subject: 'Chimie', pct: 70, questions: 10, lastAt: recent }, // 3
    { subject: 'SVT', pct: 40, questions: 12, lastAt: recent }, // 2  → Σ coef 14
    { subject: 'Anglais', pct: 80, questions: 10, lastAt: recent }, // 2 → 16
    { subject: 'Kreyòl', pct: 90, questions: 4, lastAt: recent }, // < 10 questions: out of S*
  ];
  const base = { rows, coefficients: SMP, paperCounts: papers, overall: 61, daysLeft: 169, now: NOW };

  it('passes the gate: ≈ Σ coef × pct/5 / Σ coef over S*', () => {
    const s = standingOf(base);
    // (5×12 + 4×10 + 3×14 + 2×8 + 2×16) / 16 = 190 / 16 = 11.875 → 12
    expect(s).toEqual({ mode: 'estimate', estimate20: 12, pct: 61, excluded: [] });
  });
  it('a subject under 10 questions never enters the estimate', () => {
    const s = standingOf({ ...base, rows: rows.map((r) => (r.subject === 'Kreyòl' ? { ...r, pct: 0 } : r)) });
    expect(s.estimate20).toBe(12);
  });
  it('gate 1: no coefficients (9e, concours, no filière) → readiness', () => {
    expect(standingOf({ ...base, coefficients: {} })).toEqual({ mode: 'readiness', pct: 61, excluded: [] });
  });
  it('gate 2: fewer than 3 subjects in S* → readiness', () => {
    const two = [
      { subject: 'Mathématiques', pct: 60, questions: 40, lastAt: recent },
      { subject: 'Physique', pct: 60, questions: 40, lastAt: recent },
    ];
    expect(standingOf({ ...base, rows: two }).mode).toBe('readiness');
  });
  it('gate 3: S* coefficients under 60 % of the filière (with papers) → readiness', () => {
    // Drop Anglais: Σ coef 14 < 14.4.
    expect(standingOf({ ...base, rows: rows.filter((r) => r.subject !== 'Anglais') }).mode).toBe('readiness');
  });
  it('gate 4: fewer than 40 questions → readiness (every other condition holding)', () => {
    const co = { A: 5, B: 5, C: 5 };
    const pc = { A: 3, B: 3, C: 3 };
    const mk = (q: number) => ['A', 'B', 'C'].map((subject) => ({ subject, pct: 50, questions: q, lastAt: recent }));
    expect(standingOf({ rows: mk(13), coefficients: co, paperCounts: pc, overall: 50, now: NOW }).mode).toBe('readiness'); // 39
    expect(standingOf({ rows: mk(14), coefficients: co, paperCounts: pc, overall: 50, now: NOW })).toMatchObject({ mode: 'estimate', estimate20: 10 }); // 42
  });
  it('gate 5: newest answer over 45 days old (or unknown) → readiness', () => {
    const old = rows.map((r) => ({ ...r, lastAt: NOW - 46 * 86_400_000 }));
    expect(standingOf({ ...base, rows: old }).mode).toBe('readiness');
    const undated = rows.map(({ lastAt, ...r }) => r);
    expect(standingOf({ ...base, rows: undated }).mode).toBe('readiness');
    const oneFresh = old.map((r, i) => (i === 0 ? { ...r, lastAt: NOW - 45 * 86_400_000 } : r));
    expect(standingOf({ ...base, rows: oneFresh }).mode).toBe('estimate');
  });
  it('no data: countdown with a date, none without', () => {
    expect(standingOf({ ...base, rows: [], overall: null })).toEqual({ mode: 'countdown', excluded: [] });
    expect(standingOf({ ...base, rows: [], overall: null, daysLeft: null })).toEqual({ mode: 'none', excluded: [] });
  });
  it('excluded names Français for LET (5) and SES (3), not SMP (2)', () => {
    const noFr = (co: Record<string, number>) => Object.fromEntries(Object.keys(co).filter((s) => s !== 'Français').map((s) => [s, 3]));
    for (const tr of ['LET', 'SES']) {
      const co = (TRACK_COEFFICIENTS as any)[tr];
      expect(standingOf({ rows: [], coefficients: co, paperCounts: noFr(co), overall: 50 }).excluded).toEqual(['Français']);
    }
    expect(standingOf({ rows: [], coefficients: SMP, paperCounts: noFr(SMP), overall: 50 }).excluded).toEqual([]);
  });
  it('note20Of needs 10 questions and never invents a 0', () => {
    expect(note20Of(62, 10)).toBe(12);
    expect(note20Of(62, 9)).toBeNull();
    expect(note20Of(null, 30)).toBeNull();
  });
});

describe('subjects and annales', () => {
  const smp = scopeFilter({ kind: 'bac', track: 'SMP', school: null });
  it('subjectsInScope: subjects with listed papers, coefficient order then name', () => {
    expect(subjectsInScope(INDEX, smp, TRACK_COEFFICIENTS.SMP as any)).toEqual([
      { subject: 'Mathématiques', papers: 1 }, // hidden 2024 paper not counted
      { subject: 'Physique', papers: 2 },
      { subject: 'Histoire-Géo', papers: 1 },
    ]);
    // No coefficients (MB2): most papers first, then alphabetical.
    expect(subjectsInScope(INDEX, smp, {}).map((s) => s.subject)).toEqual(['Physique', 'Histoire-Géo', 'Mathématiques']);
  });
  it('paperCountsInScope counts listed papers in scope only', () => {
    expect(paperCountsInScope(INDEX, smp)).toEqual({ 'Mathématiques': 1, 'Histoire-Géo': 1, Physique: 2 });
  });
  it('annalesByYear: newest first, modèle apart, counts match listed + scope', () => {
    expect(annalesByYear(INDEX, smp)).toEqual({ years: [{ year: '2025', count: 1 }, { year: '2022', count: 2 }], modeles: 1, total: 4 });
    expect(annalesByYear(INDEX, scopeFilter({ kind: 'concours', track: null, school: 'FMP' }))).toEqual({
      years: [{ year: '2021', count: 1 }, { year: '2020', count: 1 }], modeles: 0, total: 2,
    });
  });
});

describe('chapterFrequency', () => {
  const smp = scopeFilter({ kind: 'bac', track: 'SMP', school: null });
  const counts: Record<string, Record<string, number>> = {
    'smp-phys-25': { 'PHYS-NSIV:1': 6, 'phys.ondes': 2 },
    'smp-phys-mod': { 'PHYS-NSIV:1': 3, 'PHYS-NSIV:2': 4 },
    'ses-eco-23': { 'PHYS-NSIV:1': 50 }, // out of scope (SES)
    'smp-math-hidden': { 'PHYS-NSIV:2': 50 }, // hidden
  };
  it('sums practisable questions per chapter over the subject’s papers in scope', () => {
    expect(chapterFrequency(INDEX, smp, 'Physique', (id) => counts[id] ?? {})).toEqual([
      { chapterId: 'PHYS-NSIV:1', questions: 9, papers: 2, lastYear: 2025, official: 6, modele: 3 },
      { chapterId: 'PHYS-NSIV:2', questions: 4, papers: 1, lastYear: null, official: 0, modele: 4 },
      { chapterId: 'phys.ondes', questions: 2, papers: 1, lastYear: 2025, official: 2, modele: 0 },
    ]);
  });
  it('another subject sees none of them', () => {
    expect(chapterFrequency(INDEX, smp, 'Mathématiques', (id) => counts[id] ?? {})).toEqual([]);
  });
});

describe('shouldAutoOpenSetup', () => {
  const base = { missing: ['track'] as string[], flag: false as boolean | null, gradeChosen: true, onboardingBusy: false };
  it('opens once when something is missing', () => {
    expect(shouldAutoOpenSetup(base)).toBe(true);
    expect(shouldAutoOpenSetup({ ...base, flag: true })).toBe(false); // never twice
  });
  it('never while the flag is still being read', () => {
    expect(shouldAutoOpenSetup({ ...base, flag: null })).toBe(false);
  });
  it('never over onboarding or before the first-run class picker', () => {
    expect(shouldAutoOpenSetup({ ...base, onboardingBusy: true })).toBe(false);
    expect(shouldAutoOpenSetup({ ...base, gradeChosen: false })).toBe(false);
  });
  it('never with nothing missing', () => {
    expect(shouldAutoOpenSetup({ ...base, missing: [] })).toBe(false);
  });
  it('keys the flag per account', () => {
    expect(setupKey('u1')).toBe('edlight:monbac:setup:u1');
    expect(setupKey(null)).toBe('edlight:monbac:setup:guest');
  });
});

describe('MB2 helpers', () => {
  const M = require('../monBac') as typeof import('../monBac');
  const ht = (_fr: string, h: string) => h;

  it('subjectMark: "≈ n /20" only in estimate mode from 20 questions, "≈ n %" from 10, nothing below', () => {
    expect(M.subjectMark({ pct: 62, questions: 20 }, 'estimate')).toEqual({ value: '≈ 12', unit: ' /20', bar: 60, kind: '20', spoken: 'environ 12 sur 20' });
    expect(M.subjectMark({ pct: 62, questions: 19 }, 'estimate')).toMatchObject({ value: '≈ 62', unit: ' %', kind: 'pct', spoken: 'environ 62 pour cent' });
    expect(M.subjectMark({ pct: 62, questions: 40 }, 'readiness')).toMatchObject({ value: '≈ 62', unit: ' %' });
    expect(M.subjectMark({ pct: 62, questions: 9 }, 'estimate')).toBeNull();
    expect(M.subjectMark({ pct: null, questions: 40 }, 'estimate')).toBeNull();
    expect(M.subjectMark({ pct: 62, questions: 40 }, 'none')).toBeNull();
    expect(M.subjectMark({ pct: 62, questions: 40 }, 'countdown')).toBeNull();
    expect(M.subjectMark({ pct: 62, questions: 20 }, 'estimate', ht)!.spoken).toBe('anviwon 12 sou 20');
  });
  it('subjectNote20 gates at 20; the hero\'s note20Of stays at 10', () => {
    expect(M.subjectNote20(62, 19)).toBeNull();
    expect(M.subjectNote20(62, 20)).toBe(12);
    expect(M.note20Of(62, 10)).toBe(12);
  });
  it('one name: "Mon niveau" (/ "sans Français")', () => {
    expect(M.levelLabel()).toBe('Mon niveau');
    expect(M.levelLabel(ht)).toBe('Nivo mwen');
    expect(M.levelLabelLine(['Français'])).toBe('Mon niveau / sans Français');
    expect(M.levelLabelLine([])).toBe('Mon niveau');
    expect(M.excludedNote(['Français', 'Philosophie'])).toBe('sans Français, Philosophie');
    expect(M.excludedNote(null)).toBe('');
    expect(M.levelLabelLine(['Français'], ht)).toBe('Nivo mwen / san Français');
  });
  it('paperKindOf: "modèle" year or title → modele, else officiel', () => {
    expect(M.paperKindOf({ year: 'modèle' })).toBe('modele');
    expect(M.paperKindOf({ year: '2025', exam_title: 'Anglais — TEXTE MODÈLE' })).toBe('modele');
    expect(M.paperKindOf({ year: '2025', exam_title: 'Bac juillet 2025' })).toBe('officiel');
  });
  it('rankAskedChapters: coefficient × share × need, ≤ perSubject, a chapter once', () => {
    const f = (chapterId: string, questions: number, modele = 0) => ({ chapterId, questions, papers: 1, lastYear: 2024, official: questions - modele, modele });
    const r = M.rankAskedChapters({
      bySubject: [
        { subject: 'Économie', rows: [f('eco.a', 20), f('eco.b', 20), f('eco.c', 10), f('eco.d', 10)] },
        { subject: 'Anglais', rows: [f('ang.grammaire', 60), f('ang.voc', 40)] },
        { subject: 'Chimie', rows: [f('eco.a', 50)] },
      ],
      coefficients: { 'Économie': 4, Anglais: 2, Chimie: 2 },
      stateOf: (id) => (id === 'ang.grammaire' ? 'mastered' : id === 'ang.voc' ? 'learning' : 'new'),
      titleOf: (id) => id,
      min: 5, max: 10, perSubject: 3,
    });
    // MB4: Économie (new = 0.6): a, b 4 × 20/60 × 0.6 = 0.8, c 0.4; Anglais: grammaire mastered (dropped),
    // voc 2 × 40/100 × ½ = 0.4 (ties eco.c, more questions first).
    expect(r.map((c) => [c.chapterId, c.subject])).toEqual([['eco.a', 'Économie'], ['eco.b', 'Économie'], ['ang.voc', 'Anglais'], ['eco.c', 'Économie']]);
  });
  it('rankAskedChapters: no coefficients → subjects weigh their paper count; titles cleaned', () => {
    const r = M.rankAskedChapters({
      bySubject: [{ subject: 'Anglais', rows: [{ chapterId: 'g', questions: 8, papers: 2, lastYear: null }] }, { subject: 'SVT', rows: [{ chapterId: 's', questions: 8, papers: 2, lastYear: null }] }],
      coefficients: {}, paperCounts: { Anglais: 2, SVT: 25 },
      stateOf: () => 'new', titleOf: (id) => (id === 'g' ? 'Grammaire (anglais)' : 'Cellule'),
    });
    expect(r.map((c) => c.chapterId)).toEqual(['s', 'g']);
    expect(r[1].title).toBe('Grammaire');
  });
});

describe('MB2 share denominator', () => {
  const M = require('../monBac') as typeof import('../monBac');
  it('subjectQuestionTotals: every question of the scope\'s papers, "modèle" at ½', () => {
    const idx = [
      { exam_id: 'a', subject: 'Économie', year: '2024', _questionCount: 20 },
      { exam_id: 'b', subject: 'Économie', year: 'modèle', _questionCount: 10 },
      { exam_id: 'c', subject: 'Informatique', year: '2024', _questionCount: 4 },
      { exam_id: 'x', subject: 'Économie', year: '2024', _questionCount: 99 },
    ];
    expect(M.subjectQuestionTotals(idx, (e) => e.exam_id !== 'x', (s) => s)).toEqual({ 'Économie': 25, Informatique: 4 });
  });
  it('a subject whose papers are mostly untagged does not make one tagged chapter "the whole subject"', () => {
    const rows = (id: string, q: number) => [{ chapterId: id, questions: q, papers: 1, lastYear: 2024 }];
    const base = { coefficients: { 'Économie': 4, Anglais: 2 }, stateOf: () => 'new' as const, titleOf: (id: string) => id, min: 1 };
    const bySubject = [{ subject: 'Économie', rows: rows('eco', 2) }, { subject: 'Anglais', rows: rows('ang', 50) }];
    // MB4: even without totals, the thin share shrinks (2/60 vs 50/60).
    expect(M.rankAskedChapters({ ...base, bySubject }).map((c) => c.chapterId)).toEqual(['ang', 'eco']);
    expect(M.rankAskedChapters({ ...base, bySubject, subjectTotals: { 'Économie': 500, Anglais: 100 } }).map((c) => c.chapterId)).toEqual(['ang', 'eco']);
  });
});

describe('MB4 ranking', () => {
  const M = require('../monBac') as typeof import('../monBac');
  const f = (chapterId: string, questions: number) => ({ chapterId, questions, papers: 3, lastYear: 2024, official: questions, modele: 0 });
  const base = { titleOf: (id: string) => id, min: 1 };
  it('a coef-1 subject whose papers ask 7 questions (one chapter) ranks below a coef-3 chapter with 50 of 140', () => {
    const r = M.rankAskedChapters({
      ...base,
      bySubject: [{ subject: 'Informatique', rows: [f('info.reseaux', 7)] }, { subject: 'Mathématiques', rows: [f('math.suites', 50)] }],
      coefficients: { Informatique: 1, 'Mathématiques': 3 }, subjectTotals: { Informatique: 7, 'Mathématiques': 140 },
      stateOf: () => 'new',
    });
    // 1 × 7/60 × 0.6 = 0.07 vs 3 × 50/140 × 0.6 = 0.64.
    expect(r.map((c) => c.chapterId)).toEqual(['math.suites', 'info.reseaux']);
  });
  it('a subject with fewer than 3 papers that carry questions contributes nothing', () => {
    const args = {
      ...base, bySubject: [{ subject: 'Informatique', rows: [f('info.reseaux', 70)] }, { subject: 'Anglais', rows: [f('ang.g', 30)] }],
      coefficients: { Informatique: 1, Anglais: 2 }, stateOf: () => 'weak' as const,
    };
    expect(M.rankAskedChapters({ ...args, subjectPapers: { Informatique: 2, Anglais: 10 } }).map((c) => c.chapterId)).toEqual(['ang.g']);
    expect(M.rankAskedChapters({ ...args, subjectPapers: { Informatique: 3, Anglais: 10 } }).map((c) => c.chapterId).sort()).toEqual(['ang.g', 'info.reseaux']);
  });
  it('never-tried chapters weigh below weak ones (new 0.6, weak / refresh 1, learning 0.5)', () => {
    expect(M.NEED_WEIGHT).toMatchObject({ new: 0.6, weak: 1, refresh: 1, learning: 0.5, mastered: 0 });
    const r = M.rankAskedChapters({
      ...base, bySubject: [{ subject: 'M', rows: [f('untried', 40), f('weak', 30)] }],
      coefficients: { M: 2 }, stateOf: (id) => (id === 'weak' ? 'weak' : 'new'),
    });
    expect(r.map((c) => c.chapterId)).toEqual(['weak', 'untried']);
  });
  it('subjectQuestionPapers counts papers with questions (unknown count counts)', () => {
    const idx = [
      { subject: 'A', _questionCount: 4 }, { subject: 'A', _questionCount: 0 }, { subject: 'A' }, { subject: 'B', _questionCount: 2, out: true },
    ];
    expect(M.subjectQuestionPapers(idx, (e) => !e.out, (s) => s)).toEqual({ A: 2 });
  });
});

describe('MB4 paper kind and session', () => {
  const M = require('../monBac') as typeof import('../monBac');
  it('model signals in the title, the Bac "modèle" year; undated 9e / concours papers stay official', () => {
    expect(M.paperKindOf({ level: 'baccalaureat', year: '2025', exam_title: 'Texte modèle 2025 — Série SES — Physique' })).toBe('modele');
    expect(M.paperKindOf({ level: 'baccalaureat', year: 'modèle', exam_title: 'Egzamen fen etid segondè — Kreyòl — Tèks modèl' })).toBe('modele');
    expect(M.paperKindOf({ level: 'baccalaureat', year: 'modèle', exam_title: "EXAMENS DE FIN D'ÉTUDES SECONDAIRES" })).toBe('modele');
    expect(M.paperKindOf({ level: 'universite', year: '2017', exam_title: 'EXAMEN BLANC DES INFIRMIERES' })).toBe('modele');
    expect(M.paperKindOf({ level: 'universite', year: 'modèle', exam_title: "Simulation de l'examen national des infirmières" })).toBe('modele');
    expect(M.paperKindOf({ level: '9eme_af', year: 'modèle', exam_title: 'Sciences expérimentales – 9e AF (ex. 23, non daté)' })).toBe('officiel');
    expect(M.paperKindOf({ level: 'universite', year: 'modèle', exam_title: "Concours d'admission UEH (entité non indiquée) — Série C — Physique" })).toBe('officiel');
    expect(M.paperKindOf({ level: 'baccalaureat', year: '2025', exam_title: 'BACCALAURÉAT RÉGULIER - JUILLET 2025', nickname: 'Kurt' })).toBe('officiel');
  });
  it('paperSessionOf: the month from `session` or the title', () => {
    expect(M.paperSessionOf({ exam_title: 'BACCALAURÉAT RÉGULIER - JUILLET 2025' })).toBe('Juillet');
    expect(M.paperSessionOf({ exam_title: 'Baccalauréat Permanent - Décembre 2025 - Anglais' })).toBe('Décembre');
    expect(M.paperSessionOf({ exam_title: 'BACCALAURÉAT RÉGULIER - AOÛT 2024' })).toBe('Août');
    expect(M.paperSessionOf({ session: 'juin', exam_title: 'x' }, (_f, h) => h)).toBe('Jen');
    expect(M.paperSessionOf({ exam_title: "EXAMENS DE FIN D'ÉTUDES SECONDAIRES" })).toBeNull();
  });
});

describe('MB4 one unit, one chapter number', () => {
  const M = require('../monBac') as typeof import('../monBac');
  const ht = (_fr: string, h: string) => h;
  it('subjectUnitRule names the 20-answer rule', () => {
    expect(M.subjectUnitRule()).toBe('% tant que moins de 20 réponses');
  });
  it('chapterRightLabel: right / really answered, skips left out; null never answered', () => {
    expect(M.chapterRightLabel({ n: 3, correct: 0 })).toBe('0/3 justes');
    expect(M.chapterRightLabel({ n: 9, correct: 5, skipped: 2 })).toBe('5/7 justes');
    expect(M.chapterRightLabel({ n: 3, correct: 1 }, ht)).toBe('1/3 bon');
    expect(M.chapterRightLabel({ n: 2, skipped: 2, correct: 0 })).toBeNull();
    expect(M.chapterRightLabel(null)).toBeNull();
  });
  it('askedLabel: "21 questions au Bac" / au 9e AF / au concours', () => {
    expect(M.askedLabel(21, 'bac')).toBe('21 questions au Bac');
    expect(M.askedLabel(1, '9e')).toBe('1 question au 9e AF');
    expect(M.askedLabel(8, 'concours', ht)).toBe('8 kesyon nan konkou');
  });
  it('targetLabel follows the mark\'s unit', () => {
    expect(M.targetLabel('20', 16, 80)).toBe('Objectif 16');
    expect(M.targetLabel('pct', 16, 80)).toBe('Objectif 80 %');
    expect(M.targetLabel('20', null, 80)).toBeNull();
    expect(M.targetLabel(null, 16, 80)).toBeNull();
  });
});
