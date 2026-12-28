jest.mock('../../utils/examCatalog', () => ({ fetchSingleExam: jest.fn(), registerLocalExam: jest.fn(async () => {}) }));
jest.mock('../usePracticeSessions', () => ({}));
import { savedEntryOf, savedKeyOf, savedCandidates, prepareSavedSet } from '../useSavedQuestions';
import { registerLocalExam } from '../../utils/examCatalog';
import { questionKey } from '../../utils/similarQuestions';

const q1 = { type: 'multiple_choice', question: 'Calculer $\\sqrt{4}$', options: { a: '1', b: '2' }, correct: 'b', points: 1 };
const q2 = { type: 'multiple_choice', question: 'Deuxième question', options: { a: 'x', b: 'y' }, correct: 'a', points: 1 };
const paper = { exam_id: 'bac-2020-math', subject: 'Mathématiques', sections: [{ questions: [q1, q2] }] };

describe('useSavedQuestions helpers', () => {
  it('keys a question by its source paper, also inside a practice set', () => {
    const direct = savedKeyOf({ q: q2, examId: 'bac-2020-math' });
    const copied = savedKeyOf({ q: { ...q2, _source: { exam_id: 'bac-2020-math' } }, examId: 'custom-daily-x' });
    expect(direct).toBe(copied);
    expect(direct).toBe(`bac-2020-math:${questionKey(q2)}`);
  });

  it('stores a reference for a real paper, a copy otherwise', () => {
    const real = savedEntryOf({ q: q1, examId: 'bac-2020-math', index: 0, subject: 'Mathématiques', chapter: 'math-complexes' });
    expect(real).toMatchObject({ examId: 'bac-2020-math', index: 0, chapter: 'math-complexes', snippet: 'Calculer $\\sqrt{4}$' });
    expect(real.q).toBeUndefined();
    const bank = savedEntryOf({ q: { ...q2, _qid: 'card7' }, examId: 'custom-daily-x', index: 3, subject: 'Physique' });
    expect(bank.q).toMatchObject({ question: 'Deuxième question', correct: 'a', _qid: 'card7' });
    expect(bank.index).toBeUndefined();
    expect(bank.key).toBe('custom-daily-x:card7');
  });

  it('loads saved entries back (by stem hash, papers fetched once)', async () => {
    const fetch = jest.fn(async () => paper);
    const a = { ...savedEntryOf({ q: q2, examId: 'bac-2020-math', subject: 'Mathématiques' }), savedAt: 2, at: 2 };
    const b = { ...savedEntryOf({ q: q1, examId: 'bac-2020-math', index: 5, subject: 'Mathématiques' }), savedAt: 1, at: 1 };
    const c = { ...savedEntryOf({ q: { ...q2, _qid: 'card7' }, examId: 'custom-daily-x', subject: 'Physique' }), savedAt: 3, at: 3 };
    const got = await savedCandidates([a, b, c], fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(got.map((x) => x.q.question)).toEqual(['Deuxième question', 'Calculer $\\sqrt{4}$', 'Deuxième question']);
    expect(got[0].index).toBe(1);
  });

  it('builds a practice paper from the saved questions', async () => {
    const { fetchSingleExam } = require('../../utils/examCatalog');
    fetchSingleExam.mockResolvedValue(paper);
    const items = [q1, q2].map((q, i) => ({ ...savedEntryOf({ q, examId: 'bac-2020-math', subject: 'Mathématiques' }), savedAt: i, at: i }));
    const id = await prepareSavedSet({ items, level: 'terminale', title: 'À revoir' });
    expect(id).toMatch(/^custom-similar-/);
    const built = (registerLocalExam as jest.Mock).mock.calls[0][0];
    expect(built.exam_title).toBe('À revoir');
    expect(built.sections[0].questions).toHaveLength(2);
    expect(built.sections[0].questions[0]._source.exam_id).toBe('bac-2020-math');
    // Saved keys survive the copy: the bookmark stays filled in the set.
    expect(savedKeyOf({ q: built.sections[0].questions[0], examId: id! })).toBe(items[0].key);
  });

  it('returns null when nothing can be loaded', async () => {
    const { fetchSingleExam } = require('../../utils/examCatalog');
    fetchSingleExam.mockResolvedValue(null);
    const items = [{ ...savedEntryOf({ q: q1, examId: 'gone', subject: 'Mathématiques' }), savedAt: 1, at: 1 }];
    expect(await prepareSavedSet({ items, level: 'terminale', title: 'x' })).toBeNull();
  });
});
