jest.mock('../../contexts/store', () => {
  let state: any = { isAuthenticated: false, user: null };
  return { __esModule: true, default: Object.assign((sel: any) => sel(state), { getState: () => state, __set: (s: any) => { state = s; } }) };
});
import useStore from '../../contexts/store';
import { useSavedStore, savedOf, currentSavedOwner, GUEST_OWNER } from '../savedQuestionStore';
import { liveItems } from '../../utils/savedQuestions';

const setAuth = (uid: string | null) => (useStore as any).__set(uid ? { isAuthenticated: true, user: { uid } } : { isAuthenticated: false, user: null });
const entry = (n: number) => ({ key: `p:${n}`, examId: 'p', qid: String(n), subject: 'Physique', snippet: `Q${n}` });

beforeEach(() => { useSavedStore.setState({ byOwner: {} }); setAuth(null); });

describe('savedQuestionStore', () => {
  it('keeps one map per owner (guest when signed out)', () => {
    expect(currentSavedOwner()).toBe(GUEST_OWNER);
    useSavedStore.getState().toggle(currentSavedOwner(), entry(1));
    setAuth('u1');
    useSavedStore.getState().toggle(currentSavedOwner(), entry(2));
    expect(liveItems(savedOf(GUEST_OWNER)).map((e) => e.key)).toEqual(['p:1']);
    expect(liveItems(savedOf('u1')).map((e) => e.key)).toEqual(['p:2']);
  });

  it('carries guest saves into the account at sign-in', () => {
    useSavedStore.getState().toggle(GUEST_OWNER, entry(1), 1000);
    useSavedStore.getState().toggle('u2', entry(2), 2000);
    useSavedStore.getState().adoptGuest('u2');
    expect(liveItems(savedOf('u2')).map((e) => e.key).sort()).toEqual(['p:1', 'p:2']);
    expect(useSavedStore.getState().byOwner[GUEST_OWNER]).toBeUndefined();
  });

  it('joins a server copy by key, latest change wins', () => {
    useSavedStore.getState().toggle('u3', entry(1), 1000);
    const remote = { 'p:1': { ...entry(1), savedAt: 1000, at: 5000, removed: true }, 'p:9': { ...entry(9), savedAt: 4000, at: 4000 } };
    useSavedStore.getState().setOwnerMap('u3', remote);
    expect(liveItems(savedOf('u3')).map((e) => e.key)).toEqual(['p:9']);
  });

  it('remove only touches the owner', () => {
    useSavedStore.getState().toggle('u4', entry(1));
    useSavedStore.getState().remove('u4', 'p:1');
    expect(liveItems(savedOf('u4'))).toEqual([]);
  });
});
