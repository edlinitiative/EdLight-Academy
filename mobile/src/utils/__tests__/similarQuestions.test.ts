import {
  selectSimilar, buildMistakesSet, buildDiagnosticSet, buildPracticePaper, practiceExamId, practiceKindOf,
  candidatesOfPaper, questionKey, questionDifficulty, pickQuizSibling, type QuestionCandidate,
} from '../similarQuestions';
import { loadQuestionChapters, chaptersOfQuestion, hasChapterTags } from '../../data/questionChapters';
import { questionIdFromStem } from '../../services/adaptiveEngine';

const mc = (text: string, extra: any = {}) => ({
  type: 'multiple_choice', question: text, options: { a: 'un', b: 'deux' }, correct: 'a', number: '1', ...extra,
});
const cand = (text: string, subject: string, examId: string, extra: any = {}, level = 'terminale'): QuestionCandidate =>
  ({ q: mc(text, extra), subject, examId, level });

const target = cand('Calculer la dérivée de la fonction f définie par x au carré.', 'Mathématiques', 'bac-2020');

afterEach(() => loadQuestionChapters({ chapters: {} }));

describe('selectSimilar', () => {
  const pool = [
    cand('Calculer la dérivée de la fonction f définie par x au carré.', 'Mathématiques', 'bac-2021'), // identical stem
    cand('Résoudre l’équation 2x + 3 = 7 dans R.', 'Mathématiques', 'bac-2019'),
    cand('Donner la limite de 1/x quand x tend vers l’infini.', 'Mathématiques', 'bac-2018'),
    cand('Quelle est la formule de l’eau ?', 'Chimie', 'bac-2018'),
    cand('Calculer 3 + 4 en base dix svp.', 'Mathématiques', 'neuf-2018', {}, '9e'),
    cand('Question avec figure à lire.', 'Mathématiques', 'bac-2017', { has_figure: true }),
  ];

  it('never returns the identical question (same stem hash), even from another paper', () => {
    const got = selectSimilar(target, pool, { n: 10 });
    expect(got.map((c) => questionKey(c.q))).not.toContain(questionKey(target.q));
  });

  it('falls back to same subject and level when untagged; never other subjects, levels or non-standalone items', () => {
    const got = selectSimilar(target, pool, { n: 10 });
    expect(got.every((c) => c.subject === 'Mathématiques' && c.level === 'terminale')).toBe(true);
    expect(got).toHaveLength(2);
  });

  it('prefers the same chapter (tags map) over the subject fallback', () => {
    const limit = pool[2];
    loadQuestionChapters({
      chapters: {
        [questionIdFromStem(target.q.question)]: 'MATH-NSIV:2',
        [questionIdFromStem(limit.q.question)]: ['MATH-NSIV:2'],
        [questionIdFromStem(pool[3].q.question)]: 'MATH-NSIV:2', // a tagged Chimie question still counts as same chapter
      },
    });
    expect(hasChapterTags()).toBe(true);
    const got = selectSimilar(target, pool, { n: 3 });
    expect(got.slice(0, 2).map((c) => c.q.question).sort()).toEqual([limit.q.question, pool[3].q.question].sort());
    expect(got[2].q.question).toBe(pool[1].q.question); // then the subject fallback
  });

  it('orders by closeness of difficulty (authored, then crowd)', () => {
    const t = cand('Une question cible difficile à résoudre.', 'Physique', 'p1', { difficulty: 5 });
    const p = [
      cand('Question facile numéro un en physique.', 'Physique', 'p2', { difficulty: 1 }),
      cand('Question moyenne numéro trois en physique.', 'Physique', 'p4', { difficulty: 3 }),
      cand('Question difficile numéro deux en physique.', 'Physique', 'p3', { difficulty: 5 }),
    ];
    expect(selectSimilar(t, p, { n: 3 }).map((c) => c.q.difficulty)).toEqual([5, 3, 1]);
    // Crowd stats (≥ 20 answers) override the authored value: the "easy" one is actually hard.
    const stats = { [questionKey(p[0].q)]: { seen: 100, correct: 0 } };
    expect(questionDifficulty(p[0].q, stats)).toBe(5);
    expect(questionDifficulty(p[1].q, { [questionKey(p[1].q)]: { seen: 5, correct: 0 } })).toBe(3); // below the exposure floor
    const withStats = selectSimilar(t, p, { n: 3, stats }).map((c) => c.q.difficulty);
    expect(withStats.slice(0, 2).sort()).toEqual([1, 5]);
    expect(withStats[2]).toBe(3);
  });

  it('prefers another paper at equal difficulty, honours exclude and n', () => {
    const t = cand('La cible de cette série de tests unitaires.', 'SVT', 'same');
    const p = [cand('Une autre question du même sujet.', 'SVT', 'same'), cand('Encore une question du même sujet.', 'SVT', 'other')];
    expect(selectSimilar(t, p, { n: 1 })[0].examId).toBe('other');
    expect(selectSimilar(t, p, { n: 2, exclude: new Set([questionKey(p[1].q)]) }).map((c) => c.examId)).toEqual(['same']);
    expect(selectSimilar(t, p, { n: 0 })).toEqual([]);
  });

  it('is deterministic for a seed', () => {
    const p = Array.from({ length: 8 }, (_, i) => cand(`Question numéro ${i} de mathématiques ici.`, 'Mathématiques', `e${i}`));
    const a = selectSimilar(target, p, { n: 3, seed: 's' }).map((c) => c.examId);
    const b = selectSimilar(target, p, { n: 3, seed: 's' }).map((c) => c.examId);
    expect(a).toEqual(b);
  });
});

describe('chaptersOfQuestion', () => {
  it('reads inline tags, the stem map and examId#index keys', () => {
    expect(chaptersOfQuestion({ question: 'x', chapter: 'A:1' })).toEqual(['A:1']);
    loadQuestionChapters({ chapters: { 'bac-1#3': 'B:2' } });
    expect(chaptersOfQuestion({ question: 'pas dans la carte' }, { examId: 'bac-1', index: 3 })).toEqual(['B:2']);
    expect(chaptersOfQuestion({ question: 'pas dans la carte' })).toEqual([]);
  });
});

describe('buildMistakesSet', () => {
  it('missed standalone questions first, then siblings of every miss, interleaved, capped', () => {
    const m1 = cand('Erreur une : calculer une intégrale simple.', 'Mathématiques', 'bac');
    const m2 = cand('Erreur deux : ne tient pas seule, voir la figure.', 'Physique', 'bac', { has_figure: true });
    const pool = [
      ...Array.from({ length: 3 }, (_, i) => cand(`Maths sibling ${i} : une question autonome.`, 'Mathématiques', `m${i}`)),
      ...Array.from({ length: 3 }, (_, i) => cand(`Physique sibling ${i} : une question autonome.`, 'Physique', `p${i}`)),
    ];
    const set = buildMistakesSet({ missed: [m1, m2], pool, perMissed: 2, seed: 's' });
    expect(set[0]).toBe(m1); // m2 can't leave its paper
    expect(set.map((c) => c.subject)).toEqual(['Mathématiques', 'Mathématiques', 'Physique', 'Mathématiques', 'Physique']);
    expect(new Set(set.map((c) => questionKey(c.q))).size).toBe(set.length);
    expect(buildMistakesSet({ missed: [m1, m2], pool, perMissed: 2, max: 2, seed: 's' })).toHaveLength(2);
  });
});

describe('buildDiagnosticSet', () => {
  it('spreads 20 questions round-robin across subjects, new papers and chapters first', () => {
    const pools: Record<string, QuestionCandidate[]> = {};
    for (const s of ['Mathématiques', 'Physique', 'Chimie']) {
      pools[s] = Array.from({ length: 12 }, (_, i) => cand(`${s} diagnostic question ${i} autonome.`, s, `${s}-${i % 4}`));
    }
    const set = buildDiagnosticSet({ pools, subjects: ['Mathématiques', 'Physique', 'Chimie'], count: 20, seed: 'x' });
    expect(set).toHaveLength(20);
    const per = (s: string) => set.filter((c) => c.subject === s).length;
    expect([per('Mathématiques'), per('Physique'), per('Chimie')]).toEqual([7, 7, 6]);
    // The first 4 maths picks come from 4 different papers.
    expect(new Set(set.filter((c) => c.subject === 'Mathématiques').slice(0, 4).map((c) => c.examId)).size).toBe(4);
    expect(new Set(set.map((c) => questionKey(c.q))).size).toBe(20);
  });
  it('returns what exists when the bank is small', () => {
    const set = buildDiagnosticSet({ pools: { A: [cand('Seule question disponible ici.', 'A', 'e')] }, subjects: ['A', 'B'], seed: 'x' });
    expect(set).toHaveLength(1);
  });
});

describe('buildPracticePaper', () => {
  it('builds a normal exam doc with source, key, reviewFor and a practice id', () => {
    const items = [
      cand('Première question du paquet.', 'Mathématiques', 'bac-a'),
      { ...cand('Deuxième question du paquet.', 'Physique', 'bac-b'), reviewFor: 'ex:q_1' },
    ];
    const paper = buildPracticePaper({ items, kind: 'diagnostic', seed: 's', title: 'Mesurer mon niveau', level: 'terminale' });
    expect(paper.exam_id).toBe(practiceExamId('diagnostic', 's'));
    expect(practiceKindOf(paper.exam_id)).toBe('diagnostic');
    expect(practiceKindOf('custom-daily-x')).toBeNull();
    expect(paper).toMatchObject({ subject: 'Mathématiques, Physique', level: 'baccalaureat', diagnostic: true, custom: true, duration_minutes: null });
    expect(paper.sections[1].questions[0]).toMatchObject({ _reviewFor: 'ex:q_1', _source: { exam_id: 'bac-b' }, points: 1 });
    expect(paper.sections[0].questions[0]._qid).toBe(questionKey(items[0].q));
  });
});

describe('candidatesOfPaper', () => {
  it('keeps standalone questions with their flat index', () => {
    const paper = { exam_id: 'p', sections: [{ questions: [mc('Question autonome numéro un.'), mc('Avec figure.', { has_figure: true })] }, { questions: [mc('Question autonome numéro trois.')] }] };
    expect(candidatesOfPaper(paper, 'Maths').map((c) => c.index)).toEqual([0, 2]);
  });
});

describe('pickQuizSibling', () => {
  const raw = [
    { id: 'a', subject_code: 'CHEM-NSI', unit_no: 2 },
    { id: 'b', subject_code: 'CHEM-NSI', unit_no: '2' },
    { id: 'c', subject_code: 'CHEM-NSI', unit_no: 3 },
    { id: 'd', subject_code: 'PHYS-NSI', unit_no: 2 },
    { id: 'e', subject_code: 'chem-nsi', unit_no: 2 },
  ];
  it('picks another row of the same chapter, never itself or an excluded one', () => {
    for (let i = 0; i < 5; i++) {
      const s = pickQuizSibling(raw[0], raw, { seed: String(i) });
      expect(['b', 'e']).toContain(s.id);
    }
    expect(pickQuizSibling(raw[0], raw, { exclude: new Set(['b', 'e']) })).toBeNull();
    expect(pickQuizSibling(raw[0], raw, { usable: (r) => r.id === 'e' }).id).toBe('e');
    expect(pickQuizSibling({ id: 'z' }, raw)).toBeNull();
  });
});

describe('pickQuizSiblings', () => {
  const raw = [
    { id: 'a', subject_code: 'CHEM-NSI', unit_no: 2 },
    { id: 'b', subject_code: 'CHEM-NSI', unit_no: 2 },
    { id: 'c', subject_code: 'CHEM-NSI', unit_no: 2 },
    { id: 'd', subject_code: 'CHEM-NSI', unit_no: 3 },
  ];
  it('returns distinct same-chapter siblings, at most n', () => {
    const { pickQuizSiblings } = require('../similarQuestions');
    const got = pickQuizSiblings(raw[0], raw, 3, { seed: 'x' }).map((r: any) => r.id).sort();
    expect(got).toEqual(['b', 'c']);
    expect(pickQuizSiblings(raw[0], raw, 1, { seed: 'x' })).toHaveLength(1);
    expect(pickQuizSiblings(raw[0], raw, 3, { exclude: new Set(['b']) }).map((r: any) => r.id)).toEqual(['c']);
  });
});
