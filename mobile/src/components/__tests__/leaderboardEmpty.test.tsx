/**
 * Classements, empty / new week (Stitch 5, Ted 2026-12-29): three gold seats
 * to take, the invitation with "Jouer une partie", your row, rows 4–6 as
 * placeholders; with two players the free 3rd seat is offered instead.
 */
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
jest.mock('../../hooks/useTrivia', () => ({ useTrivia: () => ({ profile: { leaderboard: { optedIn: true, displayName: 'Samuel' } }, isAuthed: true }) }));
const mockBoard: any = { entries: [], myEntry: null, myRank: null };
jest.mock('../../hooks/useLeaderboard', () => ({
  useLeaderboard: () => ({ ...mockBoard, isLoading: false, isError: false, refetch: jest.fn(), showingLastWeek: false, deltas: {} }),
  useCollectives: () => ({ groups: [], isLoading: false }),
}));

import Leaderboard from '../Leaderboard';
import { __resetReduceMotionForTests } from '../../utils/motion';

const textOf = (root: any) => {
  const gather = (n: any): string => (typeof n === 'string' ? n : (n.children || []).map(gather).join(''));
  return root.findAll((n: any) => n.type === Text).map(gather).join(' | ');
};
const has = (root: any, id: string) => root.findAll((n: any) => n.props?.testID === id).length > 0;

beforeEach(() => {
  __resetReduceMotionForTests();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  mockBoard.entries = []; mockBoard.myEntry = null; mockBoard.myRank = null;
});

async function render(onPlay?: () => void) {
  let tree: any;
  await act(async () => { tree = renderer.create(<Leaderboard compact={false} tone="night" onPlay={onPlay} />); });
  return tree;
}

it('empty week: three seats, the invitation, your row and the placeholder rows', async () => {
  const onPlay = jest.fn();
  const tree = await render(onPlay);
  const root = tree.root;
  expect(has(root, 'podium-seat-1') && has(root, 'podium-seat-2') && has(root, 'podium-seat-3')).toBe(true);
  const text = textOf(root);
  expect(text).toContain('Sois le premier cette semaine');
  expect(text).toContain('Pas encore classé');
  expect(text).toContain('Semaine');
  expect(text).toContain('Total');
  expect(has(root, 'board-skeleton')).toBe(true);
  await act(() => { root.findAll((n: any) => n.props?.testID === 'board-play' && n.props.onPress)[0].props.onPress(); });
  expect(onPlay).toHaveBeenCalled();
  tree.unmount();
});

it('two players: the 3rd seat is offered, the others are real', async () => {
  mockBoard.entries = [{ id: 'a', xp: 1770, displayName: 'Shell' }, { id: 'b', xp: 1090, displayName: 'Kernizan' }];
  const tree = await render(jest.fn());
  const text = textOf(tree.root);
  expect(text).toContain('Shell');
  expect(text).toContain('La 3e place est à prendre');
  expect(has(tree.root, 'podium-seat-3')).toBe(true);
  expect(has(tree.root, 'podium-seat-1')).toBe(false);
  tree.unmount();
});
