/** The full École board: top ten, your neighbourhood, search. */
import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';

jest.setTimeout(30000);
const renderer: any = require('react-test-renderer');
const { act }: any = require('react-test-renderer');

jest.mock('react-native-reanimated', () => {
  const m = require('react-native-reanimated/mock');
  return { ...m, withRepeat: (v: unknown) => v, cancelAnimation: jest.fn() };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: any) => children ?? null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock('../share/ShareCardCapture', () => { const R = require('react'); return { __esModule: true, default: R.forwardRef(() => null) }; });
jest.mock('./../leaderboard/BoardCategories', () => ({ __esModule: true, default: () => null }));
jest.mock('../LeaderboardJoinModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../celebration/ChampionMedallion', () => ({ __esModule: true, default: () => null }));
jest.mock('../arena/art', () => ({ Avatar: () => null, SchoolCrest: () => null }));
jest.mock('../ui/Avatar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../hooks/useMyAvatar', () => ({ useMyAvatar: () => ({ avatar: null, loading: false }) }));
jest.mock('../../hooks/useAmbassadors', () => ({ useAmbassadorUids: () => new Set() }));
jest.mock('../../services/referralService', () => ({ logInviteSent: jest.fn() }));
jest.mock('../../services/leaderboardService', () => ({ isValidAlias: () => true, getGameRecords: jest.fn(() => Promise.resolve({})) }));

const mockState: any = { language: 'fr', user: { uid: 'me', name: 'Samuel' }, toggleAuthModal: jest.fn() };
jest.mock('../../contexts/store', () => {
  const useStore: any = (sel?: (s: any) => any) => (sel ? sel(mockState) : mockState);
  useStore.getState = () => mockState;
  return { __esModule: true, default: useStore };
});
jest.mock('../../hooks/useTrivia', () => ({ useTrivia: () => ({ profile: { leaderboard: { optedIn: true, displayName: 'Samuel', school: 'École 15' } }, isAuthed: true }) }));
const mockBoard: any = { entries: [{ id: 'a', xp: 10, displayName: 'Shell' }], myEntry: null, myRank: null, groups: [] };
jest.mock('../../hooks/useLeaderboard', () => ({
  useLeaderboard: () => ({ ...mockBoard, isLoading: false, isError: false, refetch: jest.fn(), showingLastWeek: false, deltas: {} }),
  useCollectives: () => ({ groups: mockBoard.groups, isLoading: false }),
}));

import Leaderboard from '../Leaderboard';
import { normalizeName } from '../../../../shared/leaderboardAgg';

const group = (label: string, n: number, xp: number) => ({
  key: normalizeName(label), label, totalXp: n * xp, members: n, avgXp: xp, rank: 0,
  topMembers: Array.from({ length: n }, (_, i) => ({ uid: `${label}-${i}`, displayName: 'x', xp })),
});
const textOf = (root: any) => {
  const gather = (n: any): string => (typeof n === 'string' ? n : (n.children || []).map(gather).join(''));
  return root.findAll((n: any) => n.type === Text).map(gather).join(' | ');
};
const byId = (root: any, id: string) => root.findAll((n: any) => n.props?.testID === id);

async function render() {
  let tree: any;
  await act(async () => { tree = renderer.create(<Leaderboard compact={false} tone="night" initialScope="school" />); });
  return tree;
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  // École 1 … École 20, five players each, best first; then a school of two.
  mockBoard.groups = [
    ...Array.from({ length: 20 }, (_, i) => group(`École ${i + 1}`, 5, 1000 - i * 10)),
    group('Collège Petit', 2, 40),
  ];
});

it('top ten, then your school between its neighbours; search gives the real place', async () => {
  const tree = await render();
  const root = tree.root;
  let text = textOf(root);
  expect(text).toContain('École 10');
  expect(text).not.toContain('École 11');
  expect(text).toContain('École 14');
  expect(text).toContain('École 15 (toi)');
  expect(text).toContain('École 16');
  expect(text).not.toContain('École 17');
  expect(byId(root, 'school-gap').length).toBeGreaterThan(0);

  await act(async () => { byId(root, 'school-search')[0].props.onChangeText('college'); });
  text = textOf(root);
  expect(text).toContain('Collège Petit');
  expect(text).toContain('2/5 joueurs');
  expect(text).toContain('21');
  expect(text).not.toContain('École 14');

  await act(async () => { byId(root, 'school-search')[0].props.onChangeText('zzz'); });
  expect(textOf(root)).toContain('Aucune école trouvée');
  tree.unmount();
});

it('totals-only groups are never shown as zeros; no search on the partial list', async () => {
  mockBoard.groups = mockBoard.groups.map((g: any) => ({ ...g, topMembers: [] }));
  mockBoard.entries = [{ id: 'a', xp: 70, displayName: 'Shell', school: 'École 3' }];
  const tree = await render();
  const text = textOf(tree.root);
  expect(text).toContain('École 3');
  expect(text).not.toContain('École 1');
  expect(text).not.toContain('/5 joueurs');
  expect(byId(tree.root, 'school-search')).toHaveLength(0);
  tree.unmount();
});
