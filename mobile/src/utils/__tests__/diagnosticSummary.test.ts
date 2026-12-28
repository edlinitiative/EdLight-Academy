import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildDiagnosticSummary, parseDiagnosticSummary, isDiagnosticDay, saveDiagnosticSummary, readDiagnosticSummary,
  diagnosticSummaryKey, DIAGNOSTIC_WEAKEST, weakLevelOf, pendingVerifyChapters,
} from '../diagnosticSummary';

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
