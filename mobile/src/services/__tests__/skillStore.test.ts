jest.mock('../../contexts/store', () => {
  let state: any = { isAuthenticated: false, user: null };
  return { __esModule: true, default: { getState: () => state, __set: (s: any) => { state = s; } } };
});
import useStore from '../../contexts/store';
import { useSkillStore, recordQuizBankAnswer, recordSkillAnswers, weakestSkills, skillsOf, GUEST_OWNER } from '../skillStore';

const setAuth = (uid: string | null) => (useStore as any).__set(uid ? { isAuthenticated: true, user: { uid } } : { isAuthenticated: false, user: null });

beforeEach(() => { useSkillStore.setState({ byOwner: {} }); setAuth(null); });

describe('skillStore', () => {
  it('records quiz-bank answers under the chapter, for the guest when signed out', () => {
    recordQuizBankAnswer('card1', false, { subjectCode: 'PHYS-NSIV', unitNo: 3 }, 'lesson');
    const map = skillsOf(null);
    expect(map['PHYS-NSIV:3']).toMatchObject({ n: 1, correct: 0, subject: 'Physique', chapterId: 'PHYS-NSIV:3' });
    expect(useSkillStore.getState().byOwner[GUEST_OWNER]).toBe(map);
  });

  it('falls back to the subject skill, and weakestSkills reads the signed-in owner', () => {
    setAuth('u1');
    recordSkillAnswers(['a', 'b', 'c'].map((q) => ({ qid: q, correct: false, context: 'exam' as const, subject: 'Chimie' })));
    expect(skillsOf('u1')['subj:Chimie']!.n).toBe(3);
    expect(weakestSkills('u1', 3).map((w) => w.skillId)).toEqual(['subj:Chimie']);
    expect(weakestSkills(null, 3)).toEqual([]);
  });

  it('carries guest work into the account', () => {
    recordQuizBankAnswer('card1', true, { subjectCode: 'MATH', unitNo: 1 }, 'quiz');
    useSkillStore.getState().adoptGuest('u2');
    expect(skillsOf('u2')['MATH:1']!.n).toBe(1);
    expect(useSkillStore.getState().byOwner[GUEST_OWNER]).toBeUndefined();
  });

  it('ignores answers with no skill', () => {
    recordSkillAnswers([{ qid: 'x', correct: true, context: 'quiz' }]);
    expect(skillsOf(null)).toEqual({});
  });

  it('passes a low weight through (flashcard ratings, R6)', () => {
    recordQuizBankAnswer('f1', true, { subjectCode: 'PHYS-NSIV', unitNo: 3 }, 'flashcard', 0.3);
    recordQuizBankAnswer('c1', true, { subjectCode: 'PHYS-NSIV', unitNo: 4 }, 'lesson');
    const map = skillsOf(null);
    expect(map['PHYS-NSIV:3']!.ewma).toBeCloseTo(0.5 + 0.25 * 0.3 * 0.5, 4);
    expect(map['PHYS-NSIV:3']!.recent[0].x).toBe(1);
    expect(map['PHYS-NSIV:4']!.ewma).toBeCloseTo(0.625, 4);
  });
});
