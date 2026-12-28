import { readinessExamForGrade, buildPreparation, mockExamTarget } from '../examReadiness';

describe('readinessExamForGrade', () => {
  it('shows the Bac only to NS4 and the 9e only to 9e AF', () => {
    expect(readinessExamForGrade('NS4')).toBe('bac');
    expect(readinessExamForGrade('9e')).toBe('9e');
  });
  it('hides it for every other grade and for an unknown one', () => {
    for (const g of ['7e', '8e', 'NS1', 'NS2', 'NS3', 'POSTBAC', '', null, undefined, 'xyz']) {
      expect(readinessExamForGrade(g as any)).toBeNull();
    }
  });
});


const norm = (s: string) => s;
const INDEX = [
  { exam_id: 'b1', level: 'baccalaureat', subject: 'Mathématiques' },
  { exam_id: 'b2', level: 'baccalaureat', subject: 'Chimie' },
  { exam_id: 'b3', level: 'baccalaureat', subject: 'Mathématiques' },
  { exam_id: 'n1', level: '9eme_af', subject: 'Mathématiques' },
];
const res = (id: string, pct: number, extra: Record<string, any> = {}) => ({
  id, summary: { percentage: pct, correctCount: 6, incorrectCount: 4 }, ...extra,
});

describe('buildPreparation', () => {
  it('scores each subject from that exam level only, weakest first, no-data last', () => {
    const p = buildPreparation({
      exam: 'bac', index: INDEX, normalize: norm,
      subjects: ['Mathématiques', 'Chimie', 'Physique', 'SVT'],
      coefficients: { 'Mathématiques': 3, 'Chimie': 3, 'Physique': 3, 'SVT': 4 },
      results: [res('b1', 80), res('b3', 60), res('b2', 40), res('n1', 10)],
    });
    expect(p.rows.map((r) => [r.subject, r.pct])).toEqual([
      ['Chimie', 40], ['Mathématiques', 70], ['SVT', null], ['Physique', null],
    ]);
    expect(p.rows[1]).toMatchObject({ exams: 2, questions: 20 }); // the 9e paper is not counted
    expect(p.overall).toBe(55);
    expect(p.exams).toBe(3);
  });

  it('never invents a 0 %: nothing scored → overall null and every pct null', () => {
    const p = buildPreparation({ exam: 'bac', index: INDEX, normalize: norm, subjects: ['Mathématiques', 'Chimie'], results: [] });
    expect(p.overall).toBeNull();
    expect(p.rows.every((r) => r.pct === null && r.exams === 0)).toBe(true);
  });

  it('counts 9e papers for the 9e and custom papers by their saved level', () => {
    const p = buildPreparation({
      exam: '9e', index: INDEX, normalize: norm,
      results: [res('n1', 50), res('b1', 90), res('custom-x', 70, { level: '9e', subject: 'SVT' })],
    });
    expect(p.rows.map((r) => [r.subject, r.pct])).toEqual([['Mathématiques', 50], ['SVT', 70]]);
  });

  it('skips a mixed custom paper (several subjects) instead of crediting one', () => {
    const p = buildPreparation({ exam: 'bac', index: INDEX, normalize: norm, results: [res('custom-y', 90, { level: 'terminale', subject: 'Mathématiques, Chimie' })] });
    expect(p.rows).toEqual([]);
  });
});

describe('daysUntilExam (MENFP 2026-2027 calendar)', () => {
  const { daysUntilExam, EXAM_START_DATES } = require('../examReadiness');
  it('uses the official start dates', () => {
    expect(EXAM_START_DATES).toEqual({ bac: '2027-06-28', '9e': '2027-06-14' });
  });
  it('counts whole local days to the first exam day', () => {
    expect(daysUntilExam('bac', new Date(2027, 5, 27, 23, 30))).toBe(1);
    expect(daysUntilExam('bac', new Date(2026, 11, 28, 9))).toBe(182);
    expect(daysUntilExam('9e', new Date(2027, 5, 4, 8))).toBe(10);
  });
  it('is 0 on the day itself and null afterwards (never negative)', () => {
    expect(daysUntilExam('bac', new Date(2027, 5, 28, 18))).toBe(0);
    expect(daysUntilExam('bac', new Date(2027, 5, 29, 8))).toBeNull();
    expect(daysUntilExam('9e', new Date(2027, 6, 1))).toBeNull();
  });
  it('is null without an exam', () => {
    expect(daysUntilExam(null)).toBeNull();
  });
});


describe('buildPreparation hideWithoutPapers', () => {
  it('drops a série subject with no paper at that level and no score', () => {
    const p = buildPreparation({ exam: 'bac', index: INDEX, normalize: norm, subjects: ['Mathématiques', 'Français'], results: [], hideWithoutPapers: true });
    expect(p.rows.map((r) => r.subject)).toEqual(['Mathématiques']);
  });
});

describe('mockExamTarget', () => {
  const IX = [
    { exam_id: 'm2019', level: 'baccalaureat', subject: 'Mathématiques', year: '2019', tracks: ['ALL'] },
    { exam_id: 'm2024', level: 'baccalaureat', subject: 'Mathématiques', year: '2024', tracks: ['SES'] },
    { exam_id: 'm2022', level: 'baccalaureat', subject: 'Mathématiques', year: '2022', tracks: ['SVT'] },
    { exam_id: 'c2023', level: 'baccalaureat', subject: 'Chimie', year: '2023', tracks: ['ALL'] },
  ];
  it('no scores yet: opens the newest core paper of the student’s série, never an empty list', () => {
    const rows = [{ subject: 'Français', pct: null, exams: 0, questions: 0 }];
    expect(mockExamTarget({ rows, index: IX, exam: 'bac', normalize: norm })).toEqual({ kind: 'overview', examId: 'm2024', subject: 'Mathématiques' });
    const svt = (e: any) => e.tracks.includes('ALL') || e.tracks.includes('SVT');
    expect(mockExamTarget({ rows, index: IX, exam: 'bac', normalize: norm, inTrack: svt })).toEqual({ kind: 'overview', examId: 'm2022', subject: 'Mathématiques' });
  });
  it('with scores: the weakest scored subject that has papers', () => {
    const rows = [{ subject: 'Français', pct: 20, exams: 1, questions: 4 }, { subject: 'Chimie', pct: 40, exams: 1, questions: 4 }];
    expect(mockExamTarget({ rows, index: IX, exam: 'bac', normalize: norm })).toEqual({ kind: 'browser', subject: 'Chimie' });
  });
  it('falls back to the landing when the catalog is empty', () => {
    expect(mockExamTarget({ rows: [], index: [], exam: 'bac', normalize: norm })).toEqual({ kind: 'landing' });
  });
});
