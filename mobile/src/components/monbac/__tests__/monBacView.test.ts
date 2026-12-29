import { dayLine, hoursLabel, frequentChapters, tileValue, tileStatus, compactStanding, subjectStatus, chapterStatusWord, progressValueText } from '../monBacView';
import type { WeekDay } from '../../../utils/studyCalendar';

const fr = (f: string) => f;
const TODAY = '2026-12-30';
const day = (date: string, state: WeekDay['state'], item: WeekDay['item'] = null): WeekDay => ({ date, state, item });

describe('dayLine', () => {
  it('today shows the plan item and is the start', () => {
    const l = dayLine(day(TODAY, 'today', { date: TODAY, kind: 'practice', subject: 'Physique', minutes: 15, questions: 10 }), TODAY);
    expect(l).toEqual({ kind: 'practice', today: true, subject: 'Physique', minutes: 15, questions: 10 });
  });
  it('a future mock / Bac blanc / rest day shows what is planned', () => {
    expect(dayLine(day('2027-01-02', 'planned', { date: '2027-01-02', kind: 'mock', subject: 'Chimie', minutes: 120 }), TODAY))
      .toEqual({ kind: 'mock', today: false, subject: 'Chimie', minutes: 120 });
    expect(dayLine(day('2027-01-02', 'planned', { date: '2027-01-02', kind: 'bacBlanc', minutes: 180 }), TODAY).kind).toBe('bacBlanc');
    expect(dayLine(day('2027-01-03', 'rest', { date: '2027-01-03', kind: 'rest', minutes: 0 }), TODAY).kind).toBe('rest');
  });
  it('a past day says what happened, never the old plan', () => {
    expect(dayLine(day('2026-12-28', 'done'), TODAY)).toEqual({ kind: 'done', today: false });
    expect(dayLine(day('2026-12-29', 'missed'), TODAY)).toEqual({ kind: 'missed', today: false });
    expect(dayLine(day('2026-12-27', 'rest'), TODAY).kind).toBe('rest');
  });
  it('a day without a plan item says none', () => {
    expect(dayLine(day('2027-01-01', 'planned'), TODAY)).toEqual({ kind: 'none', today: false });
  });
  it('before the diagnostic, today is "Mesurer mon niveau" whatever the plan (MB2)', () => {
    const it0 = day(TODAY, 'today', { date: TODAY, kind: 'practice', subject: 'Physique', minutes: 15, questions: 10 });
    expect(dayLine(it0, TODAY, { firstStep: 'diagnostic' })).toEqual({ kind: 'diagnostic', today: true });
    // Other days keep the plan.
    expect(dayLine(day('2027-01-02', 'planned', { date: '2027-01-02', kind: 'practice', subject: 'Chimie', minutes: 15 }), TODAY, { firstStep: 'diagnostic' }).kind).toBe('practice');
    expect(dayLine(it0, TODAY, { firstStep: null }).kind).toBe('practice');
  });
});

describe('hoursLabel', () => {
  it('formats durations', () => {
    expect(hoursLabel(120, fr)).toBe('2 h');
    expect(hoursLabel(150, fr)).toBe('2 h 30');
    expect(hoursLabel(45, fr)).toBe('45 min');
    expect(hoursLabel(0, fr)).toBe('');
    expect(hoursLabel(180, (_f, h) => h)).toBe('3 è');
  });
});

describe('frequentChapters', () => {
  const index = [
    { exam_id: 'p1', subject: 'Mathématiques', year: '2024' },
    { exam_id: 'p2', subject: 'Mathématiques', year: '2022' },
    { exam_id: 'p3', subject: 'Physique', year: '2025' },
    { exam_id: 'out', subject: 'Physique', year: '2025' },
  ];
  const counts: Record<string, Record<string, number>> = {
    p1: { 'MATH:1': 6, 'math.suites': 4, untitled: 30 },
    p2: { 'MATH:1': 3, 'math.suites': 3 },
    p3: { 'PHYS:2': 8, 'MATH:1': 1, rare: 2 },
    out: { 'PHYS:2': 100 },
  };
  const titles: Record<string, string> = { 'MATH:1': 'Fonctions', 'math.suites': 'Suites', 'PHYS:2': 'Ondes', rare: 'Rare' };
  const run = (o: Record<string, unknown> = {}) => frequentChapters(index, (e) => e.exam_id !== 'out', {
    titleOf: (id) => titles[id] ?? '', countsOfExam: (id) => counts[id] ?? {}, normalize: (s) => s, minPapers: 1, ...o,
  });

  it('without coefficients: weighted by each subject\'s papers × the chapter\'s share, ≤ 3 a subject', () => {
    const r = run();
    // MB4 shares over max(total, 60): Physique (1 paper) PHYS:2 8/60 → 0.13; Maths (2 papers):
    // MATH:1 2 × 9/60 → 0.30, suites 2 × 7/60 → 0.23 (all new: × 0.6 each).
    expect(r.map((c) => c.chapterId)).toEqual(['MATH:1', 'math.suites', 'PHYS:2']);
  });
  it('a chapter belongs to each subject that asks it; counts, papers and newest year per subject', () => {
    const m = run().find((c) => c.chapterId === 'MATH:1')!;
    expect(m).toMatchObject({ subject: 'Mathématiques', displaySubject: 'Mathématiques', title: 'Fonctions', questions: 9, papers: 2, lastYear: 2024, state: 'new' });
  });
  it('coefficients and the student\'s need re-rank; mastered chapters drop', () => {
    const r = run({ coefficients: { Physique: 4, 'Mathématiques': 1 }, stateOf: (id: string) => (id === 'math.suites' ? 'mastered' : id === 'MATH:1' ? 'learning' : 'weak') } as any);
    expect(r.map((c) => [c.chapterId, c.state])).toEqual([['PHYS:2', 'weak'], ['MATH:1', 'learning']]);
  });
  it('official papers weigh twice a "modèle" one', () => {
    const idx = [{ exam_id: 'o', subject: 'M', year: '2024' }, { exam_id: 'm', subject: 'M', year: 'modèle' }];
    const c: Record<string, Record<string, number>> = { o: { a: 6 }, m: { b: 10 } };
    const r = frequentChapters(idx, () => true, { titleOf: (id) => id.toUpperCase(), countsOfExam: (id) => c[id] ?? {}, normalize: (x) => x, minPapers: 1 });
    expect(r.map((x) => x.chapterId)).toEqual(['a', 'b']); // 6 vs 10 × ½
  });
  it('drops untitled chapters, chapters under min, papers out of scope; caps per subject and in all', () => {
    const ids = run().map((c) => c.chapterId);
    expect(ids).not.toContain('untitled');
    expect(ids).not.toContain('rare');
    expect(run().find((c) => c.chapterId === 'PHYS:2')!.questions).toBe(8);
    expect(run({ max: 1 }).length).toBe(1);
    expect(run({ perSubject: 1 }).map((c) => c.chapterId)).toEqual(['MATH:1', 'PHYS:2']);
  });
  it('9e physics on an SVT paper shows as Physique; "(anglais)" leaves the title', () => {
    const idx = [{ exam_id: 'n', subject: 'SVT', year: '2024' }, { exam_id: 'e', subject: 'Anglais', year: '2024' }];
    const c: Record<string, Record<string, number>> = { n: { 'PHYS-NSI:3': 9 }, e: { 'ang.grammaire': 9 } };
    const r = frequentChapters(idx, () => true, {
      titleOf: (id) => (id === 'ang.grammaire' ? 'Grammaire et conjugaison (anglais)' : 'Physique (forces, pression)'),
      countsOfExam: (id) => c[id] ?? {}, normalize: (x) => x, minPapers: 1,
    });
    expect(r.find((x) => x.chapterId === 'PHYS-NSI:3')).toMatchObject({ subject: 'SVT', displaySubject: 'Physique', title: 'Forces, pression' });
    expect(r.find((x) => x.chapterId === 'ang.grammaire')!.title).toBe('Grammaire et conjugaison');
  });
  it('empty index → empty list', () => {
    expect(frequentChapters([], () => true, { titleOf: () => 'x' })).toEqual([]);
  });
});

describe('MB2 status words', () => {
  const s = { pct: 62, note20: 12, questions: 25, weak: 0, verify: 0, statusLoaded: true };
  it('amber with work, "À jour" only at the target, otherwise nothing', () => {
    expect(subjectStatus({ ...s, weak: 1 }, 14, 70, 'estimate')).toEqual({ tone: 'warn', word: '1 à travailler' });
    expect(subjectStatus({ ...s, verify: 2 }, 14, 70, 'estimate')).toEqual({ tone: 'warn', word: 'À vérifier' });
    expect(subjectStatus(s, 14, 70, 'estimate')).toBeNull(); // 12 < 14
    expect(subjectStatus(s, 12, 70, 'estimate')).toEqual({ tone: 'ok', word: 'À jour' });
    expect(subjectStatus({ ...s, note20: null, questions: 15 }, 12, 60, 'estimate')).toEqual({ tone: 'ok', word: 'À jour' }); // % vs targetPct
    expect(subjectStatus({ ...s, note20: null, questions: 15 }, 12, 70, 'estimate')).toBeNull();
    expect(subjectStatus({ ...s, statusLoaded: false }, 10, 50, 'estimate')).toBeNull();
    expect(subjectStatus(s, 10, 50, 'none')).toBeNull();
  });
  it('chapter rows: weak / refresh amber, learning accent, mastered green, new nothing', () => {
    expect(chapterStatusWord('weak')).toEqual({ tone: 'warn', word: 'À travailler' });
    expect(chapterStatusWord('refresh')?.tone).toBe('warn');
    expect(chapterStatusWord('learning')).toEqual({ tone: 'accent', word: 'En progrès' });
    expect(chapterStatusWord('mastered')?.word).toBe('Maîtrisé');
    expect(chapterStatusWord('new')).toBeNull();
    expect(chapterStatusWord(null)).toBeNull();
  });
});

describe('tile value and status', () => {
  const s = { pct: 62, note20: 12, weak: 0, verify: 0, statusLoaded: true };
  it('estimate mode: "≈ n /20" from 20 answered questions, "≈ n %" from 10, nothing below (MB2)', () => {
    expect(tileValue(s, 'estimate')).toEqual({ value: '≈ 12', unit: ' /20', bar: 60, approx: true, spoken: 'environ 12 sur 20' });
    expect(tileValue({ ...s, questions: 20 }, 'estimate')?.unit).toBe(' /20');
    expect(tileValue({ ...s, note20: null, questions: 19 }, 'estimate')).toMatchObject({ value: '≈ 62', unit: ' %' });
    expect(tileValue({ ...s, note20: null, questions: 9 }, 'estimate')).toBeNull();
  });
  it('readiness mode speaks "≈ n %"', () => {
    expect(tileValue({ ...s, questions: 30 }, 'readiness')).toEqual({ value: '≈ 62', unit: ' %', bar: 62, approx: true, spoken: 'environ 62 pour cent' });
  });
  it('never a 0 for no data, nothing in light mode', () => {
    expect(tileValue({ ...s, pct: null, note20: null }, 'readiness')).toBeNull();
    expect(tileValue(s, 'none')).toBeNull();
  });
  it('status dot: amber when work or check, green when up to date, none unmeasured / loading', () => {
    expect(tileStatus({ ...s, weak: 2 }, 'readiness')).toBe('warn');
    expect(tileStatus({ ...s, verify: 1 }, 'estimate')).toBe('warn');
    expect(tileStatus(s, 'readiness')).toBe('ok');
    expect(tileStatus({ ...s, pct: null }, 'readiness')).toBeNull();
    expect(tileStatus({ ...s, statusLoaded: false }, 'readiness')).toBeNull();
    expect(tileStatus(s, 'none')).toBeNull();
  });
});

describe('compactStanding', () => {
  const sep = '  /  ';
  it('folds each mode into one line', () => {
    expect(compactStanding({ mode: 'estimate', estimate20: 12, daysLeft: 182 }, sep)).toBe('≈ 12/20  /  182 j');
    expect(compactStanding({ mode: 'readiness', pct: 62, daysLeft: 182 }, sep)).toBe('62 %  /  182 j');
    expect(compactStanding({ mode: 'countdown', daysLeft: 182 }, sep)).toBe('182 j');
    expect(compactStanding({ mode: 'readiness', pct: 40, daysLeft: null }, sep)).toBe('40 %');
    expect(compactStanding({ mode: 'none', daysLeft: 10 }, sep)).toBe('');
  });
});

describe('progressValueText (Examens / Ta progression)', () => {
  it('prints exactly one ≈ for every mark tileValue returns', () => {
    for (const pct of [0, 12, 62, 100]) {
      for (const questions of [1, 19, 20, 80]) {
        for (const mode of ['estimate', 'readiness'] as const) {
          const m = tileValue({ pct, questions } as any, mode);
          if (!m) continue;
          const text = progressValueText(m);
          expect(text).toMatch(/^≈ \d+ (%|\/20)$/);
          expect(text).not.toContain('≈ ≈');
        }
      }
    }
  });
  it('does not double a ≈ already on the value', () => {
    expect(progressValueText({ value: '≈ ≈ 62', unit: ' %' })).toBe('≈ 62 %');
    expect(progressValueText({ value: '62', unit: ' %' })).toBe('≈ 62 %');
  });
});
