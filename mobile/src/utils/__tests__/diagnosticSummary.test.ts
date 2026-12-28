import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildDiagnosticSummary, parseDiagnosticSummary, isDiagnosticDay, saveDiagnosticSummary, readDiagnosticSummary,
  diagnosticSummaryKey, DIAGNOSTIC_WEAKEST,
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
  it('≈ n/20, and the 3 weakest chapters with a miss, chapters before subjects', () => {
    const s = buildDiagnosticSummary({ rows, correct: 9, total: 20, labelOf, at: AT });
    expect(DIAGNOSTIC_WEAKEST).toBe(3);
    expect(s).toMatchObject({ v: 1, estimate20: 9, correct: 9, total: 20, at: AT });
    expect(s.weakest.map((w) => w.label)).toEqual(['Électricité', 'Nombres complexes', 'Suites']);
    expect(s.weakest[1]).toEqual({ skillId: 'MATH:3', kind: 'chapter', chapterId: 'MATH:3', subject: 'Mathématiques', label: 'Nombres complexes', correct: 1, total: 3 });
  });
  it('untagged questions give a subject, marked as such', () => {
    const s = buildDiagnosticSummary({ rows: [row(0, false, [], 'Chimie'), row(1, true, [], 'Chimie')], correct: 1, total: 20, labelOf, at: AT });
    expect(s.weakest).toEqual([{ skillId: 'subj:Chimie', kind: 'subject', subject: 'Chimie', label: 'Chimie', correct: 1, total: 2 }]);
  });
  it('no estimate under the minimum; nothing weak when all right', () => {
    const s = buildDiagnosticSummary({ rows: [row(0, true, ['MATH:1'])], correct: 1, total: 3, labelOf, at: AT });
    expect(s.estimate20).toBeNull();
    expect(s.weakest).toEqual([]);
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
