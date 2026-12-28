const mockStore: Record<string, any> = {};
jest.mock('../../utils/examCatalog', () => ({
  fetchCatalogIndex: jest.fn(async () => []),
  fetchSingleExam: jest.fn(async (id: string) => mockStore[id] ?? null),
  registerLocalExam: jest.fn(async (e: any) => { mockStore[e.exam_id] = e; }),
}));
jest.mock('../../services/answerEventsService', () => ({ loadQuestionStats: jest.fn(async () => ({})) }));

import { draftOwnerFor, GUEST_DRAFT_OWNER, weakSetExamId, prepareWeakSet } from '../usePracticeSessions';
import { readLocalExamDraft } from '../../../../shared/examDraft';

describe('guest diagnostic draft owner', () => {
  it('the account, else a guest only for the diagnostic', () => {
    expect(draftOwnerFor('u1', { diagnostic: true })).toBe('u1');
    expect(draftOwnerFor(null, { diagnostic: true })).toBe(GUEST_DRAFT_OWNER);
    expect(draftOwnerFor(null, { practice: 'similar' } as any)).toBeNull();
    expect(draftOwnerFor(undefined, null)).toBeNull();
  });
  it('a guest mirror is never restored into an account', () => {
    const raw = JSON.stringify({ uid: GUEST_DRAFT_OWNER, status: 'in_progress', answers: { 0: 'a' } });
    expect(readLocalExamDraft(raw, GUEST_DRAFT_OWNER)).not.toBeNull();
    expect(readLocalExamDraft(raw, 'u1')).toBeNull();
  });
});

describe('the result day\'s weakest-chapter set', () => {
  it('one id per student per day', () => {
    expect(weakSetExamId('u1', '2026-12-28')).toBe(weakSetExamId('u1', '2026-12-28'));
    expect(weakSetExamId('u1', '2026-12-28')).not.toBe(weakSetExamId('u1', '2026-12-29'));
    expect(weakSetExamId(null, '2026-12-28')).not.toBe(weakSetExamId('u1', '2026-12-28'));
    expect(weakSetExamId(null, '2026-12-28')).toMatch(/^custom-similar-/);
  });
  it('reopens the day\'s paper as is (same set from Home and Examens)', async () => {
    const id = weakSetExamId('u1', '2026-12-28');
    mockStore[id] = { exam_id: id, sections: [{ questions: [{ question: 'x' }] }], countsAsDaily: true };
    await expect(prepareWeakSet({ chapterId: 'MATH:3', subject: 'Mathématiques', title: 'Complexes' }, 10, { uid: 'u1', date: '2026-12-28' })).resolves.toBe(id);
  });
  it('null when the bank has nothing for the chapter', async () => {
    await expect(prepareWeakSet({ chapterId: 'MATH:3', subject: 'Mathématiques' }, 10, { uid: 'u2', date: '2026-12-28' })).resolves.toBeNull();
  });
});
