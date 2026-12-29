import { readinessExamForGrade, buildPreparation, mockExamTarget, skillReadinessBySubject } from '../examReadiness';
import { applySkillAnswer, type SkillRecord } from '../skills';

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

describe('readiness that rewards progress', () => {
  const { recordSkillEvents } = require('../skills');
  const DAY = 86_400_000;
  const NOW = new Date(2026, 11, 28, 12).getTime();
  const base = { exam: 'bac' as const, index: INDEX, normalize: norm, subjects: ['Mathématiques', 'Chimie', 'Physique'], now: NOW };
  const paper = (id: string, pct: number, correct: number, incorrect: number, extra: Record<string, any> = {}) =>
    ({ id, submitted_at_ms: NOW - DAY, summary: { percentage: pct, correctCount: correct, incorrectCount: incorrect }, ...extra });
  const answers = (skills: any, subject: string, results: boolean[], context: string, t0: number) => recordSkillEvents(skills, results.map((ok, i) => ({
    skillIds: [`subj:${subject}`], subject, answer: { qid: `${context}-${t0}-${i}`, correct: ok, at: t0 + i, context },
  })));
  const pctOf = (p: any, s: string) => p.rows.find((r: any) => r.subject === s)?.pct;

  it('weights papers by graded questions, not one vote per paper', () => {
    const p = buildPreparation({ ...base, results: [paper('b1', 80, 32, 8), paper('custom-m', 20, 1, 4, { level: 'terminale', subject: 'Mathématiques' })] });
    expect(pctOf(p, 'Mathématiques')).toBe(73); // (80×40 + 20×5) / 45
  });

  it('recent papers weigh more', () => {
    const old = paper('b1', 40, 4, 6, { submitted_at_ms: NOW - 120 * DAY });
    const recent = paper('b3', 80, 8, 2, { submitted_at_ms: NOW - DAY });
    expect(pctOf(buildPreparation({ ...base, results: [old, recent] }), 'Mathématiques')).toBeGreaterThan(60);
  });

  it('mistakes, similar, review and daily sets are not papers (practising errors never lowers readiness)', () => {
    const before = buildPreparation({ ...base, results: [paper('b1', 60, 6, 4)] });
    const after = buildPreparation({ ...base, results: [
      paper('b1', 60, 6, 4),
      paper('custom-mistakes-1', 0, 0, 10, { level: 'terminale', subject: 'Mathématiques' }),
      paper('custom-similar-1', 0, 0, 3, { level: 'terminale', subject: 'Mathématiques' }),
      paper('custom-review-1', 0, 0, 5, { level: 'terminale', subject: 'Mathématiques' }),
      paper('custom-daily-1', 0, 0, 10, { level: 'terminale', subject: 'Mathématiques' }),
    ] });
    expect(after.overall).toBe(before.overall);
  });

  it('the diagnostic is the first data point', () => {
    const diag = { id: 'custom-diagnostic-abc', level: 'terminale', subject: 'Mathématiques, Chimie', submitted_at_ms: NOW - DAY, summary: { percentage: 50 },
      subjectBreakdown: { 'Mathématiques': { earned: 3, total: 10, correct: 3, incorrect: 7 }, 'Chimie': { earned: 7, total: 10, correct: 7, incorrect: 3 } } };
    const p = buildPreparation({ ...base, results: [diag] });
    expect(pctOf(p, 'Mathématiques')).toBe(30);
    expect(pctOf(p, 'Chimie')).toBe(70);
    expect(p.overall).toBe(50);
  });

  it('a student who practises their errors and improves sees readiness go up', () => {
    // A Bac Maths paper at 40 %: its answers are in the skill model too.
    const results = [paper('b1', 40, 4, 6)];
    let skills = answers({}, 'Mathématiques', [true, true, true, true, false, false, false, false, false, false], 'exam', NOW - DAY);
    const r0 = buildPreparation({ ...base, results, skills }).overall!;
    // Mistakes set: mostly right. Readiness rises.
    skills = answers(skills, 'Mathématiques', [true, true, false, true, true, true], 'review', NOW - DAY / 2);
    const r1 = buildPreparation({ ...base, results, skills }).overall!;
    expect(r1).toBeGreaterThan(r0);
    // Next day's daily (a mixed set): 8/10. Higher still.
    skills = answers(skills, 'Mathématiques', [true, true, true, false, true, true, true, true, false, true], 'daily', NOW - 3600_000);
    const r2 = buildPreparation({ ...base, results, skills }).overall!;
    expect(r2).toBeGreaterThan(r1);
  });

  it('a wrong answer while practising errors never lowers readiness; a right one never dilutes it', () => {
    const results = [paper('b1', 90, 9, 1)];
    let skills = answers({}, 'Mathématiques', [true, false, false, true], 'daily', NOW - DAY);
    const r0 = buildPreparation({ ...base, results, skills }).overall!;
    skills = answers(skills, 'Mathématiques', [false, false, false, false, false, false], 'review', NOW - DAY / 2);
    expect(buildPreparation({ ...base, results, skills }).overall).toBe(r0);
    skills = answers(skills, 'Mathématiques', [true], 'similar', NOW - DAY / 3);
    expect(buildPreparation({ ...base, results, skills }).overall!).toBeGreaterThanOrEqual(r0);
  });

  it('a guest with only a diagnostic in the skill model has a readiness', () => {
    const skills = answers({}, 'Chimie', [true, true, false, true], 'diagnostic', NOW - DAY);
    const p = buildPreparation({ ...base, results: [], skills });
    expect(pctOf(p, 'Chimie')).not.toBeNull();
    expect(p.overall).not.toBeNull();
  });
});

// R6: drills move readiness both ways, never below the last assessment.

describe('skillReadinessBySubject with drills (R6)', () => {
  const T = 1_700_000_000_000;
  const after = (steps: Array<[boolean, 'daily' | 'review']>) => {
    let r: SkillRecord | undefined;
    steps.forEach(([ok, ctx], i) => { r = applySkillAnswer(r, { qid: `q${i}`, correct: ok, at: T + i, context: ctx }); });
    return { ...r!, subject: 'Physique', chapterId: 'PHYS:1' };
  };
  const pct = (rec: SkillRecord) => skillReadinessBySubject({ 'PHYS:1': rec }, (x) => x).Physique.pct;
  it('a wrong drill answer lowers it, but not under the assessment', () => {
    const assessed = after([[true, 'daily'], [false, 'daily']]);
    const drilledUp = after([[true, 'daily'], [false, 'daily'], [true, 'review'], [true, 'review']]);
    const drilledDown = after([[true, 'daily'], [false, 'daily'], [true, 'review'], [true, 'review'], [false, 'review']]);
    expect(pct(drilledUp)).toBeGreaterThan(pct(assessed));
    expect(pct(drilledDown)).toBeLessThan(pct(drilledUp));
    const floor = after([[true, 'daily'], [false, 'daily'], ...Array.from({ length: 30 }, () => [false, 'review'] as [boolean, 'review'])]);
    expect(pct(floor)).toBeCloseTo(pct(assessed), 6);
  });
});

describe('scope params (Mon Bac concours)', () => {
  const { subjectAttempts, levelPaperCounts } = require('../examReadiness');
  const U = [
    { exam_id: 'u-fmp', level: 'universite', subject: 'Chimie', school: 'FMP' },
    { exam_id: 'u-fmp2', level: 'universite', subject: 'SVT', school: 'FMP' },
    { exam_id: 'u-inag', level: 'universite', subject: 'Chimie', school: 'INAGHEI' },
    { exam_id: 'b1', level: 'baccalaureat', subject: 'Chimie' },
  ];
  const fmp = (e: any) => e?.school === 'FMP';
  const results = [res('u-fmp', 80, { submitted_at_ms: 1000 }), res('u-inag', 20, { submitted_at_ms: 2000 }), res('b1', 10)];

  it('a concours scope scores only its school', () => {
    const p = buildPreparation({ exam: 'concours', index: U, normalize: norm, results, inScope: fmp });
    expect(p.rows.map((r) => [r.subject, r.pct])).toEqual([['Chimie', 80]]);
    expect(p.overall).toBe(80);
    const all = buildPreparation({ exam: 'concours', index: U, normalize: norm, results });
    expect(all.rows.find((r) => r.subject === 'Chimie')?.pct).toBe(50);
  });
  it('withLastAt attaches the newest scored answer; off by default', () => {
    const p = buildPreparation({ exam: 'concours', index: U, normalize: norm, results, withLastAt: true });
    expect(p.rows.find((r) => r.subject === 'Chimie')?.lastAt).toBe(2000);
    const q = buildPreparation({ exam: 'concours', index: U, normalize: norm, results });
    expect(q.rows[0]).not.toHaveProperty('lastAt');
  });
  it('levelPaperCounts, subjectAttempts and mockExamTarget honour the scope', () => {
    expect(levelPaperCounts(U, 'concours', norm, { inScope: fmp })).toEqual({ Chimie: 1, SVT: 1 });
    expect(levelPaperCounts(U, 'concours', norm)).toEqual({ Chimie: 2, SVT: 1 });
    expect(subjectAttempts({ exam: 'concours', results, index: U, subject: 'Chimie', normalize: norm, inScope: fmp }).map((a: any) => a.examId)).toEqual(['u-fmp']);
    expect(mockExamTarget({ rows: [], index: U, exam: 'concours', normalize: norm, inScope: (e: any) => e?.school === 'INAGHEI' }))
      .toEqual({ kind: 'overview', examId: 'u-inag', subject: 'Chimie' });
  });
  it('a levelRe override replaces the level pattern', () => {
    const p = buildPreparation({ exam: 'bac', index: U, normalize: norm, results, levelRe: /univ/i, inScope: fmp });
    expect(p.overall).toBe(80);
  });
});

describe('skills count only toward their own exam level', () => {
  const { recordSkillEvents } = require('../skills');
  const NOW = new Date(2026, 11, 28, 12).getTime();
  const answered = (skills: any, skillId: string, subject: string, n: number) => recordSkillEvents(skills, Array.from({ length: n }, (_, i) => ({
    skillIds: [skillId], subject, answer: { qid: `${skillId}-${i}`, correct: true, at: NOW - 3600_000 + i, context: 'daily' },
  })));
  const nine = { exam: '9e' as const, results: [], index: INDEX, normalize: norm, subjects: ['Anglais'], now: NOW };
  const bac = { ...nine, exam: 'bac' as const };
  const pctOf = (p: any) => p.rows.find((r: any) => r.subject === 'Anglais')?.pct ?? null;

  it('a Bac-level chapter skill does not count for the 9e (and lifts the Bac)', () => {
    const skills = answered({}, 'ang.comprehension', 'Anglais', 8); // taxonomy level "terminale"
    expect(pctOf(buildPreparation({ ...nine, skills }))).toBeNull();
    expect(pctOf(buildPreparation({ ...bac, skills }))).not.toBeNull();
  });
  it('a 9e chapter skill counts for the 9e, not for the Bac', () => {
    const skills = answered({}, 'ang.communication', 'Anglais', 8); // taxonomy level "9e"
    expect(pctOf(buildPreparation({ ...nine, skills }))).not.toBeNull();
    expect(pctOf(buildPreparation({ ...bac, skills }))).toBeNull();
  });
  it('a subject skill (no level) counts for the Bac only', () => {
    const skills = answered({}, 'subj:Anglais', 'Anglais', 8);
    expect(pctOf(buildPreparation({ ...nine, skills }))).toBeNull();
    expect(pctOf(buildPreparation({ ...bac, skills }))).not.toBeNull();
  });
  it('course chapters outside the taxonomy go by their class code', () => {
    const { skillLevelOf } = require('../examReadiness');
    expect(skillLevelOf('PHYS-NSIV:99')).toBe('terminale');
    expect(skillLevelOf('HIST-NSI:99')).toBe('9e');
    expect(skillLevelOf('PHYS-NSIII:99')).toBe('none');
    expect(skillLevelOf('PHYS-NSII:7')).toBe('terminale'); // a Bac paper's chapter (taxonomy wins)
  });
});
