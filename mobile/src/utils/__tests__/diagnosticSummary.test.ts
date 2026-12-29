import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildDiagnosticSummary, parseDiagnosticSummary, isDiagnosticDay, saveDiagnosticSummary, readDiagnosticSummary,
  diagnosticSummaryKey, DIAGNOSTIC_WEAKEST, weakLevelOf, pendingVerifyChapters,
  weightedEstimate20, estimateLabel, verifyStatusOf, pendingVerifyTargets, promotedVerifyTargets, diagnosticWeakNow,
  workList, workCountBySubject, verifyCountBySubject,
} from '../diagnosticSummary';
import { applySkillAnswer, markGuess, type SkillRecord } from '../skills';
import { TRACK_COEFFICIENTS } from '../../config/trackConfig';

const row = (index: number, correct: boolean, chapters: string[], subject = 'Mathématiques') => ({ index, correct, subject, chapters });
const labels: Record<string, string> = { 'MATH:3': 'Nombres complexes', 'MATH:1': 'Suites', 'MATH:5': 'Probabilités', 'PHYS:2': 'Électricité' };
const labelOf = (id: string, r: { subject: string }) => labels[id] ?? r.subject;
const AT = new Date(2026, 11, 28, 15).getTime();

beforeEach(async () => { await AsyncStorage.clear(); });

describe('buildDiagnosticSummary', () => {
  const rows = [
    row(0, false, ['MATH:3']), row(1, false, ['MATH:3']), row(2, true, ['MATH:3']),
    row(3, true, ['MATH:1']), row(4, false, ['MATH:1']),
    row(5, false, ['PHYS:2'], 'Physique'),
    row(6, true, ['MATH:5']), row(7, true, ['MATH:5']),
    row(8, false, [], 'Chimie'),
  ];
  it('≈ n/20; "à travailler" needs 2 misses, a single miss is "à vérifier"', () => {
    const s = buildDiagnosticSummary({ rows, correct: 9, total: 20, labelOf, at: AT });
    expect(DIAGNOSTIC_WEAKEST).toBe(3);
    expect(s).toMatchObject({ v: 1, estimate20: 9, correct: 9, total: 20, at: AT });
    expect(s.weakest.map((w) => w.label)).toEqual(['Nombres complexes']);
    expect(s.weakest[0]).toEqual({ skillId: 'MATH:3', level: 'travailler', kind: 'chapter', chapterId: 'MATH:3', subject: 'Mathématiques', label: 'Nombres complexes', correct: 1, total: 3 });
    // Single misses, weakest first, chapters before subjects.
    expect(s.verify.map((w) => [w.label, w.level])).toEqual([['Électricité', 'verifier'], ['Suites', 'verifier'], ['Chimie', 'verifier']]);
  });
  it('no right answer over 2+ questions is "à travailler"', () => {
    const s = buildDiagnosticSummary({ rows: [row(0, false, ['PHYS:2'], 'Physique'), row(1, false, ['PHYS:2'], 'Physique')], correct: 0, total: 20, labelOf, at: AT });
    expect(s.weakest.map((w) => w.skillId)).toEqual(['PHYS:2']);
    expect(s.verify).toEqual([]);
  });
  it('untagged questions give a subject, marked as such', () => {
    const s = buildDiagnosticSummary({ rows: [row(0, false, [], 'Chimie'), row(1, false, [], 'Chimie'), row(2, true, [], 'Chimie')], correct: 1, total: 20, labelOf, at: AT });
    expect(s.weakest).toEqual([{ skillId: 'subj:Chimie', level: 'travailler', kind: 'subject', subject: 'Chimie', label: 'Chimie', correct: 1, total: 3 }]);
  });
  it('caps each list at 3', () => {
    const many = ['A:1', 'A:2', 'A:3', 'A:4'].flatMap((id, k) => [row(k * 2, false, [id]), row(k * 2 + 1, false, [id])]);
    const s = buildDiagnosticSummary({ rows: many, correct: 0, total: 20, labelOf, at: AT });
    expect(s.weakest).toHaveLength(3);
  });
  it('no estimate under the minimum; nothing weak when all right', () => {
    const s = buildDiagnosticSummary({ rows: [row(0, true, ['MATH:1'])], correct: 1, total: 3, labelOf, at: AT });
    expect(s.estimate20).toBeNull();
    expect(s.weakest).toEqual([]);
  });
});

describe('weakLevelOf', () => {
  it.each([
    [1, 1, null], [0, 1, 'verifier'], [1, 2, 'verifier'], [2, 3, 'verifier'],
    [0, 2, 'travailler'], [1, 3, 'travailler'], [0, 3, 'travailler'], [3, 5, 'travailler'],
  ])('%i right of %i → %s', (ok, n, level) => {
    expect(weakLevelOf(ok, n)).toBe(level);
  });
});

describe('parse: summaries written before R12', () => {
  it('re-sorts the old single list by the same rule', () => {
    const old = {
      v: 1, estimate20: 10, correct: 10, total: 20, at: AT,
      weakest: [
        { skillId: 'MATH:3', kind: 'chapter', chapterId: 'MATH:3', label: 'Nombres complexes', correct: 0, total: 2 },
        { skillId: 'MATH:1', kind: 'chapter', chapterId: 'MATH:1', label: 'Suites', correct: 1, total: 2 },
        { skillId: 'MATH:5', kind: 'chapter', chapterId: 'MATH:5', label: 'Probabilités', correct: 2, total: 2 },
      ],
    };
    const s = parseDiagnosticSummary(JSON.stringify(old))!;
    expect(s.weakest.map((w) => [w.skillId, w.level])).toEqual([['MATH:3', 'travailler']]);
    expect(s.verify.map((w) => [w.skillId, w.level])).toEqual([['MATH:1', 'verifier']]);
  });
});

describe('pendingVerifyChapters', () => {
  const s = buildDiagnosticSummary({ rows: [row(0, false, ['MATH:1']), row(1, true, ['MATH:1']), row(2, false, ['PHYS:2'], 'Physique')], correct: 1, total: 20, labelOf, at: AT });
  it('"à vérifier" chapters wait until answered again after the diagnostic', () => {
    expect(pendingVerifyChapters(s, {})).toEqual(new Set(['MATH:1', 'PHYS:2']));
    expect(pendingVerifyChapters(s, { 'MATH:1': { lastAt: AT - 1000 }, 'PHYS:2': { lastAt: AT + 60_000 } })).toEqual(new Set(['MATH:1']));
    expect(pendingVerifyChapters(null, {})).toEqual(new Set());
  });
});

describe('estimate20: weighted by the filière\'s coefficients (R14 decision 4)', () => {
  const SMP = (TRACK_COEFFICIENTS as any).SMP as Record<string, number>;
  // 10 Maths (coef 5): 8 right; 10 Français (coef 2): 2 right. Raw 10/20.
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => row(i, i < 8, [], 'Mathématiques')),
    ...Array.from({ length: 10 }, (_, i) => row(10 + i, i < 2, [], 'Français')),
  ];
  it('Σ coef × rate / Σ coef, on 20: Maths counts more in SMP', () => {
    // (5 × 0.8 + 2 × 0.2) / 7 × 20 = 12.57 → 13
    expect(weightedEstimate20(rows, 20, SMP)).toBe(13);
    const s = buildDiagnosticSummary({ rows, correct: 10, total: 20, labelOf, at: AT, coefficients: SMP });
    expect(s).toMatchObject({ estimate20: 13, weighted: true, correct: 10 });
    expect(estimateLabel(s)).toBe('≈ 13/20');
  });
  it('raw when fewer than 2 subjects carry a coefficient, or no coefficients', () => {
    const one = rows.slice(0, 10);
    expect(weightedEstimate20(one, 20, SMP)).toBeNull();
    expect(weightedEstimate20(rows, 20, null)).toBeNull();
    expect(weightedEstimate20(rows.map((r) => ({ ...r, subject: 'Inconnue' })), 20, SMP)).toBeNull();
    const s = buildDiagnosticSummary({ rows, correct: 11, total: 20, labelOf, at: AT });
    expect(s.estimate20).toBe(11);
    expect(s.weighted).toBeUndefined();
    expect(estimateLabel(s)).toBe('11/20 justes');
    expect(estimateLabel(s, true)).toBe('11/20 bon');
  });
  it('no estimate under the minimum, weighted or not; label null', () => {
    expect(weightedEstimate20(rows.slice(0, 4), 4, SMP)).toBeNull();
    expect(estimateLabel({ estimate20: null })).toBeNull();
  });
  it('the weighted flag survives storage', () => {
    const s = buildDiagnosticSummary({ rows, correct: 10, total: 20, labelOf, at: AT, coefficients: SMP });
    expect(parseDiagnosticSummary(JSON.stringify(s))!.weighted).toBe(true);
  });
});

describe('"à vérifier" lifecycle (R14 decision 1)', () => {
  const s = buildDiagnosticSummary({
    rows: [row(0, false, ['MATH:1']), row(1, true, ['MATH:1']), row(2, false, ['PHYS:2'], 'Physique'), row(3, false, [], 'Chimie')],
    correct: 1, total: 20, labelOf, at: AT,
  });
  // The diagnostic's own answers (at AT) and later ones.
  const rec = (chapterId: string, subject: string, later: boolean[]): SkillRecord => {
    let r: SkillRecord | undefined = applySkillAnswer(undefined, { qid: `${chapterId}-d`, correct: false, at: AT, context: 'diagnostic' });
    later.forEach((ok, i) => { r = applySkillAnswer(r, { qid: `${chapterId}-${i}`, correct: ok, at: AT + (i + 1) * 3_600_000, context: 'daily' }); });
    return { ...r!, subject, chapterId };
  };
  it('verifyStatusOf: the first answer after the diagnostic decides', () => {
    expect(verifyStatusOf(undefined, AT)).toBe('pending');
    expect(verifyStatusOf(rec('MATH:1', 'Mathématiques', []), AT)).toBe('pending');
    expect(verifyStatusOf(rec('MATH:1', 'Mathématiques', [true]), AT)).toBe('cleared');
    expect(verifyStatusOf(rec('MATH:1', 'Mathématiques', [false]), AT)).toBe('promoted');
    expect(verifyStatusOf(rec('MATH:1', 'Mathématiques', [false, true]), AT)).toBe('promoted');
    expect(verifyStatusOf({ lastAt: AT + 1, recent: undefined as any }, AT)).toBe('cleared');
  });
  it('verifyStatusOf: a right answer flagged "au hasard" leaves it pending (R16)', () => {
    const guessed = markGuess(rec('MATH:1', 'Mathématiques', [true]), 'MATH:1-0')!;
    expect(guessed.recent.some((a) => a.g)).toBe(true);
    expect(verifyStatusOf(guessed, AT)).toBe('pending');
    // The next real answer decides.
    const thenRight = applySkillAnswer(guessed, { qid: 'MATH:1-9', correct: true, at: AT + 9 * 3_600_000, context: 'daily' })!;
    expect(verifyStatusOf(thenRight, AT)).toBe('cleared');
    const thenWrong = applySkillAnswer(guessed, { qid: 'MATH:1-9', correct: false, at: AT + 9 * 3_600_000, context: 'daily' })!;
    expect(verifyStatusOf(thenWrong, AT)).toBe('promoted');
    // Excluded (x) right answers do not decide either; a wrong one always does.
    const t = AT + 3_600_000;
    expect(verifyStatusOf({ lastAt: t, recent: [{ q: 'a', c: 1, t, x: 1 }] }, AT)).toBe('pending');
    expect(verifyStatusOf({ lastAt: t, recent: [{ q: 'a', c: 0, t, x: 1 }] }, AT)).toBe('promoted');
  });
  it('pending targets: chapters only (a check needs a chapter), with normalized subjects', () => {
    expect(pendingVerifyTargets(s, {}, (x) => x.toUpperCase())).toEqual([
      { subject: 'PHYSIQUE', chapterId: 'PHYS:2' }, { subject: 'MATHÉMATIQUES', chapterId: 'MATH:1' },
    ]);
  });
  it('day 1 → day 2: a right check clears, a wrong one promotes to "à travailler"', () => {
    const day2 = { 'MATH:1': rec('MATH:1', 'Mathématiques', [true]), 'PHYS:2': rec('PHYS:2', 'Physique', [false]) };
    expect(pendingVerifyTargets(s, day2)).toEqual([]);
    expect(pendingVerifyChapters(s, day2)).toEqual(new Set(['subj:Chimie']));
    const now = AT + 2 * 86_400_000;
    expect(promotedVerifyTargets(s, day2, (x) => x, now)).toEqual([{ subject: 'Physique', chapterId: 'PHYS:2' }]);
    const lists = diagnosticWeakNow(s, day2);
    expect(lists.weakest.map((w) => [w.skillId, w.level])).toEqual([['PHYS:2', 'travailler']]);
    expect(lists.verify.map((w) => w.skillId)).toEqual(['subj:Chimie']);
  });
  it('a promoted chapter leaves the list once the skill model has it (no longer new / weak)', () => {
    const better = rec('PHYS:2', 'Physique', [false, true, true, true, true, true]);
    expect(promotedVerifyTargets(s, { 'PHYS:2': better }, (x) => x, AT + 2 * 86_400_000)).toEqual([]);
  });
});

describe('workList: the one "à travailler" list', () => {
  // A guest's result day: 3 chapters "à travailler" in the diagnostic, two of
  // them with under 3 answers (skill state 'new'), one "à vérifier".
  const answers = (qid: string, results: boolean[], at = AT - 3_600_000) => {
    let r: SkillRecord | undefined;
    results.forEach((ok, i) => { r = applySkillAnswer(r, { qid: `${qid}-${i}`, correct: ok, at: at + i * 60_000, context: 'diagnostic' }); });
    return r!;
  };
  const w = (skillId: string, subject: string, level: 'travailler' | 'verifier', correct: number, total: number) =>
    ({ skillId, level, kind: 'chapter' as const, chapterId: skillId, subject, label: skillId, correct, total });
  const summary = {
    v: 1 as const, estimate20: 11, correct: 11, total: 20, at: AT,
    weakest: [w('MATH:1', 'Mathématiques', 'travailler', 0, 3), w('CHEM:4', 'Chimie', 'travailler', 0, 2), w('PHYS:12', 'Physique', 'travailler', 1, 4)],
    verify: [w('MATH:3', 'Mathématiques', 'verifier', 1, 2)],
  };
  const skills: Record<string, SkillRecord> = {
    'MATH:1': { ...answers('m1', [false, false, false]), subject: 'Mathématiques', chapterId: 'MATH:1' },
    'CHEM:4': { ...answers('c4', [false, false]), subject: 'Chimie', chapterId: 'CHEM:4' },
    'PHYS:12': { ...answers('p12', [false, true, false, false]), subject: 'Physique', chapterId: 'PHYS:12' },
    'MATH:3': { ...answers('m3', [true, false]), subject: 'Mathématiques', chapterId: 'MATH:3' },
    // weak from lessons, not in the diagnostic's list
    'MATH:7': { ...answers('m7', [false, false, true, false], AT - 9 * 3_600_000), subject: 'Mathématiques', chapterId: 'MATH:7' },
  };
  it('keeps the diagnostic chapters still "new" (0/2) and adds skill-weak ones, no duplicates', () => {
    const l = workList(summary, skills, AT);
    expect(l.work.map((x) => [x.skillId, x.source])).toEqual([
      ['MATH:1', 'diagnostic'], ['CHEM:4', 'diagnostic'], ['PHYS:12', 'diagnostic'], ['MATH:7', 'skill'],
    ]);
    expect(l.work.find((x) => x.skillId === 'CHEM:4')).toMatchObject({ state: 'new', correct: 0, total: 2 });
    expect(l.verify.map((x) => x.skillId)).toEqual(['MATH:3']);
  });
  it('counts per subject from the same list (Examens / Cours rows)', () => {
    const m = workCountBySubject(summary, skills, (x) => x, AT);
    expect(Object.fromEntries(m)).toEqual({ 'Mathématiques': 2, Chimie: 1, Physique: 1 });
  });
  it('counts the pending "à vérifier" per subject; a done check leaves it', () => {
    expect(Object.fromEntries(verifyCountBySubject(summary, {}, (x) => x))).toEqual({ 'Mathématiques': 1 });
    // MATH:3 answered after the diagnostic (passed or missed): no longer pending.
    const checked = { 'MATH:3': { ...answers('m3b', [true], AT + 3_600_000), subject: 'Mathématiques', chapterId: 'MATH:3' } };
    expect(verifyCountBySubject(summary, checked, (x) => x).size).toBe(0);
    expect(verifyCountBySubject(null, {}).size).toBe(0);
  });
  it('drops a diagnostic chapter once the skill model has it progressing', () => {
    const better = { ...skills, 'CHEM:4': { ...answers('c4b', [false, false, true, true, true, true, true, true], AT - 3_600_000), subject: 'Chimie', chapterId: 'CHEM:4' } };
    expect(workList(summary, better, AT + 3_600_000).work.map((x) => x.skillId)).not.toContain('CHEM:4');
  });
  it('no summary: the skill model alone', () => {
    expect(workList(null, skills, AT).work.every((x) => x.source === 'skill' && x.state === 'weak')).toBe(true);
  });
});

describe('storage + day', () => {
  it('round-trips per student; a new account sees the guest one; unreadable = null', async () => {
    const s = buildDiagnosticSummary({ rows: [row(0, false, ['MATH:3'])], correct: 11, total: 20, labelOf, at: AT });
    await saveDiagnosticSummary(null, s);
    expect(await readDiagnosticSummary(null)).toEqual(s);
    expect(await readDiagnosticSummary('u1')).toEqual(s); // just signed in: the guest's
    await saveDiagnosticSummary('u1', { ...s, correct: 12 });
    expect((await readDiagnosticSummary('u1'))?.correct).toBe(12);
    await AsyncStorage.setItem(diagnosticSummaryKey('u2'), '{bad');
    await AsyncStorage.removeItem(diagnosticSummaryKey(null));
    expect(await readDiagnosticSummary('u2')).toBeNull();
    expect(parseDiagnosticSummary(JSON.stringify({ total: 20 }))).toBeNull();
    expect(diagnosticSummaryKey(undefined)).toBe('edlight:diagnostic-summary:guest');
  });
  it('isDiagnosticDay: the local calendar day it was taken', () => {
    expect(isDiagnosticDay({ at: AT }, new Date(2026, 11, 28, 23, 59).getTime())).toBe(true);
    expect(isDiagnosticDay({ at: AT }, new Date(2026, 11, 29, 0, 1).getTime())).toBe(false);
    expect(isDiagnosticDay(null)).toBe(false);
  });
});

describe('R26: a check that can never run leaves the plan', () => {
  const ds = require('../diagnosticSummary');
  const summary = {
    v: 1, estimate20: 11, correct: 11, total: 20, at: 1000, weakest: [],
    verify: [{ skillId: 'MATH-NSIV:3', level: 'verifier', kind: 'chapter', chapterId: 'MATH-NSIV:3', subject: 'Mathématiques', label: 'Suites numériques' }],
  };
  it('pending until marked uncheckable, then gone from every list', () => {
    expect([...ds.pendingVerifyChapters(summary, {})]).toEqual(['MATH-NSIV:3']);
    const next = ds.withUncheckable(summary, ['MATH-NSIV:3']);
    expect(next.unchecked).toEqual(['MATH-NSIV:3']);
    expect(ds.pendingVerifyChapters(next, {}).size).toBe(0);
    expect(ds.pendingVerifyTargets(next, {})).toEqual([]);
    expect(ds.workList(next, {}).verify).toEqual([]);
    expect(ds.withUncheckable(next, ['MATH-NSIV:3'])).toBe(next);
  });
  it('workList counts answered questions only (a skip is not a wrong answer)', () => {
    const { applySkillAnswer: apply } = require('../skills');
    let r = apply(undefined, { qid: 'a', correct: false, at: 2000, context: 'daily', weight: 0.5, skip: true });
    r = apply(r, { qid: 'b', correct: false, at: 2001, context: 'daily', weight: 0.5, skip: true });
    r = apply(r, { qid: 'c', correct: false, at: 2002, context: 'daily', weight: 0.5, skip: true });
    const s2 = { ...summary, verify: [], weakest: [{ skillId: 'MATH-NSIV:1', level: 'travailler', kind: 'chapter', chapterId: 'MATH-NSIV:1', subject: 'Mathématiques', label: 'Nombres complexes', correct: 0, total: 3 }] };
    const item = ds.workList(s2, { 'MATH-NSIV:1': { ...r, chapterId: 'MATH-NSIV:1', subject: 'Mathématiques' } }).work[0];
    expect(item).toMatchObject({ correct: 0, total: 0 });
  });
});
