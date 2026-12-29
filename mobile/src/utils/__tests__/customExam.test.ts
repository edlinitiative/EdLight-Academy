import {
  subjectBanks, isThemeTag, isStandaloneQuestion, buildCustomExam, generateCustomExam,
  candidatePapers, customExamSize, isCustomExamId,
} from '../customExam';
import { flattenQuestions } from '../examUtils';
import { mulberry32 } from '../seededDraw';

const mc = (n: number, text: string, extra: Record<string, any> = {}) => ({
  number: n, type: 'multiple_choice', question: text, options: { a: '1', b: '2', c: '3' }, correct: 'a', points: 3, ...extra,
});

function paper(id: string, subject: string, topics: string[], questions: any[], level = 'baccalaureat', more: Record<string, any> = {}) {
  return {
    index: {
      exam_id: id, subject, level, year: '2019', topics,
      _typeCounts: { multiple_choice: questions.length }, ...more,
    },
    full: { exam_id: id, subject, level, year: '2019', sections: [{ section_title: 'PARTIE A', instructions: '', questions }] },
  };
}

const MATH_A = paper('m1', 'Mathématiques', ['PARTIE A', 'Fonctions', 'Probabilités'], [
  mc(1, 'Quelle est la dérivée de x² sur R ?'),
  mc(2, 'Combien vaut ln(1) exactement ?'),
  mc(3, 'Résoudre e^x = 1 dans R, la solution est :'),
]);
const MATH_B = paper('m2', 'Mathématiques', ['Fonctions', 'Géométrie'], [
  mc(1, 'Quelle est la limite de 1/x en +∞ ?'),
  mc(2, 'Dans la figure ci-dessus, que vaut l’angle ABC ?'), // refers outside → skipped
  mc(3, 'Une question avec figure', { has_figure: true }), // figure → skipped
]);
const MATH_C = paper('m3', 'Mathématiques', ['Fonctions', 'Statistiques'], [mc(1, 'Quelle est la moyenne de 2, 4 et 6 ?')]);
const CHEM = paper('c1', 'Chimie', ['Alcools', 'Gaz'], [
  mc(1, 'Quelle est la formule brute de l’éthanol ?'),
  mc(2, 'Quel gaz est produit par la fermentation ?'),
  { number: 3, type: 'essay', question: 'Disserter sur la chimie verte.', points: 10 }, // not drawable
]);
const PHILO = paper('p1', 'Philosophie', ['Éthique', 'Logique', 'Épistémologie'], [], 'baccalaureat', { _typeCounts: { essay: 4, short_answer: 6 } });
const HIDDEN = paper('h1', 'Mathématiques', ['Fonctions'], [mc(1, 'Question d’un doublon masqué ?')], 'baccalaureat', { hidden: true });
const NINTH = paper('n1', 'Mathématiques', ['Fonctions'], [mc(1, 'Question de 9e AF, combien font 2+2 ?')], '9eme_af');

const ALL = [MATH_A, MATH_B, MATH_C, CHEM, PHILO, HIDDEN, NINTH];
const INDEX = ALL.map((p) => p.index);
const BY_ID: Record<string, any> = Object.fromEntries(ALL.map((p) => [p.full.exam_id, p.full]));
const fetchExam = jest.fn(async (id: string) => BY_ID[id] ?? null);

describe('isThemeTag', () => {
  it('keeps real themes and drops section headings', () => {
    expect(isThemeTag('Fonctions')).toBe(true);
    expect(isThemeTag('Acides & Bases')).toBe(true);
    for (const t of ['PARTIE A', 'A. Questions à Choix Multiples', 'Première partie — III. Exercices', '1 - Vocabulary', 'ÉTUDE DE TEXTE', 'Série C : Musique']) {
      expect(isThemeTag(t)).toBe(false);
    }
  });
});

describe('subjectBanks', () => {
  it('lists the level’s drawable subjects with themes tagged on enough papers', () => {
    const banks = subjectBanks(INDEX, 'terminale', 2);
    expect(banks.map((b) => b.subject)).toEqual(['Mathématiques', 'Chimie']); // no hidden, no 9e, no essay-only Philosophie
    const math = banks[0];
    expect(math.papers).toBe(3);
    expect(math.themes[0]).toEqual({ theme: 'Fonctions', papers: 3 });
    expect(math.themes.map((t) => t.theme)).not.toContain('Probabilités'); // tagged once < minPapers
    expect(math.themes.map((t) => t.theme)).not.toContain('PARTIE A');
  });
  it('switches level', () => {
    expect(subjectBanks(INDEX, '9e', 1).map((b) => b.subject)).toEqual(['Mathématiques']);
  });
});

describe('isStandaloneQuestion', () => {
  it('rejects questions that depend on the rest of the paper', () => {
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?'))).toBe(true);
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?', { has_figure: true }))).toBe(false);
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?', { choice_group: 'C' }))).toBe(false);
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?', { number: 'B.2' }))).toBe(false);
    expect(isStandaloneQuestion(mc(1, 'D’après le texte, que pense l’auteur ?'))).toBe(false);
    expect(isStandaloneQuestion({ number: 1, type: 'calculation', question: 'Soit f.\na) Calculer f(0).\nb) Étudier f.', correct: 'x' })).toBe(false);
    // A section's reading text now travels with the question (utils/questionContext),
    // unless the paper flags it as rebuilt or partial.
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?'), { passage: 'Un long texte…' })).toBe(true);
    expect(isStandaloneQuestion(mc(1, 'Quelle est la dérivée de x² ?'), { passage: 'Un long texte…', passage_partial: true })).toBe(false);
    expect(isStandaloneQuestion({ number: 1, type: 'essay', question: 'Disserter longuement.' })).toBe(false);
  });
});

describe('buildCustomExam', () => {
  const papers = [MATH_A.full, MATH_B.full, MATH_C.full, CHEM.full];

  it('builds a runnable exam: sections per subject, standalone questions, ExamTake shape', () => {
    const exam = buildCustomExam(papers, { level: 'terminale', subjects: ['Mathématiques', 'Chimie'], count: 6, durationMin: 60, seed: 7 });
    expect(isCustomExamId(exam.exam_id)).toBe(true);
    expect(exam.duration_minutes).toBe(60);
    expect(exam.level).toBe('baccalaureat');
    expect(exam.subject).toBe('Mathématiques, Chimie'); // ExamTake's multi-subject form
    expect(exam.sections.map((s: any) => s.section_title)).toEqual(['Maths', 'Chimie']); // display label; key stays in exam.subject
    // Balanced: 3 + 3 (Chemistry has only 2 drawable → 2, the rest from maths).
    expect(customExamSize(exam)).toBe(6);
    expect(exam.sections[1].questions).toHaveLength(2);
    const flat = flattenQuestions(exam);
    expect(flat).toHaveLength(6);
    for (const q of flat) {
      expect(q.type).toBe('multiple_choice');
      expect(q.has_figure).toBeFalsy();
      expect(q.question).not.toMatch(/ci-dessus/);
      expect(q._subExGroup).toBeNull();
      expect(q._source.exam_id).toMatch(/^[mc]\d$/);
    }
    expect(exam.total_points).toBe(18);
  });

  it('is deterministic for a seed and caps at what the bank holds', () => {
    const a = buildCustomExam(papers, { level: 'terminale', subjects: ['Mathématiques'], count: 40, durationMin: null, seed: 3 });
    const b = buildCustomExam(papers, { level: 'terminale', subjects: ['Mathématiques'], count: 40, durationMin: null, seed: 3 });
    expect(a).toEqual(b);
    expect(customExamSize(a)).toBe(5); // 3 + 1 + 1 standalone maths questions exist
    expect(a.duration_minutes).toBeNull(); // "Libre"
    expect(a.subject).toBe('Mathématiques');
  });

  it('spreads a subject across papers before repeating one', () => {
    const exam = buildCustomExam(papers, { level: 'terminale', subjects: ['Mathématiques'], count: 3, durationMin: 30, seed: 11 });
    const sources = exam.sections[0].questions.map((q: any) => q._source.exam_id);
    expect(new Set(sources).size).toBe(3);
  });
});

describe('candidatePapers + generateCustomExam', () => {
  it('filters papers by theme', () => {
    const list = candidatePapers(INDEX, { level: 'terminale', subjects: ['Mathématiques'], themes: ['Géométrie'], count: 10, durationMin: 30 }, mulberry32(1));
    expect(list.map((e) => e.exam_id)).toEqual(['m2']);
  });

  it('applies a theme only to its own subject', () => {
    const list = candidatePapers(INDEX, { level: 'terminale', subjects: ['Mathématiques', 'Chimie'], themes: ['Géométrie'], count: 10, durationMin: 30 }, mulberry32(1));
    expect(list.map((e) => e.exam_id).sort()).toEqual(['c1', 'm2']);
  });

  it('fetches only matching papers and returns the built exam', async () => {
    fetchExam.mockClear();
    const exam = await generateCustomExam(INDEX, { level: 'terminale', subjects: ['Chimie'], count: 10, durationMin: 120, seed: 5 }, fetchExam);
    expect(fetchExam.mock.calls.map((c) => c[0])).toEqual(['c1']);
    expect(customExamSize(exam)).toBe(2);
    expect(exam.duration_minutes).toBe(120);
  });

  it('returns an empty exam (never throws) when nothing matches', async () => {
    const exam = await generateCustomExam(INDEX, { level: 'terminale', subjects: ['Philosophie'], count: 10, durationMin: 30, seed: 5 }, fetchExam);
    expect(customExamSize(exam)).toBe(0);
  });
});
