/**
 * Arène › Compétitions (Stitch navy band + season track, 2026-12-29): the
 * focal is the real championship (with its stages) or Tournoi privé, never
 * empty; the rail, the league card and the live line show real data only.
 */
import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';

jest.setTimeout(30000);

interface TestNode {
  props: Record<string, any>;
  type: unknown;
  children: Array<TestNode | string>;
  findAll(pred: (n: TestNode) => boolean): TestNode[];
  findAllByType(type: unknown): TestNode[];
}
const renderer: { create(element: React.ReactElement): { root: TestNode; unmount(): void } } =
  require('react-test-renderer');
const { act }: { act(callback: () => unknown): any } = require('react-test-renderer');

const mockWithRepeat = jest.fn((v: unknown) => v);
jest.mock('react-native-reanimated', () => {
  const m = require('react-native-reanimated/mock');
  return { ...m, withRepeat: (...a: unknown[]) => mockWithRepeat(...(a as [unknown])), cancelAnimation: jest.fn() };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('../arenaHaptics', () => {
  const h = { choose: jest.fn(), commit: jest.fn(), confirmed: jest.fn(), correct: jest.fn(), wrong: jest.fn(), celebrate: jest.fn() };
  return { __esModule: true, default: h, arenaHaptics: h, hapticsAllowed: () => false };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
  useIsFocused: () => true,
  useRoute: () => ({ params: {} }),
}));

const mockState: any = { language: 'fr', user: null, toggleAuthModal: jest.fn(), grade: null };
jest.mock('../../../contexts/store', () => {
  const useStore: any = (sel: (s: any) => any) => sel(mockState);
  useStore.getState = () => mockState;
  return { __esModule: true, default: useStore };
});

const mockHub: any = { status: 'ready', stale: false, primary: { kind: 'none' }, watchable: null, lastFinished: null, retry: jest.fn() };
jest.mock('../../../hooks/useArena', () => ({
  useArenaHub: () => mockHub,
  useNow: () => 1_000_000_000_000,
}));
const mockTrivia: any = { profile: null, level: { level: 1, xp: 0 } };
jest.mock('../../../hooks/useTrivia', () => ({ useTrivia: () => mockTrivia }));
jest.mock('../../../hooks/useMyAvatar', () => ({ useMyAvatar: () => ({ avatar: null, loading: false }) }));

const mockMember = (uid: string, xp: number) => ({ uid, xp });
const mockKey = (label: string): string => jest.requireActual('../../../../../shared/leaderboardAgg').normalizeName(label);
const mockSchool = (label: string, xps: number[]) => ({
  key: mockKey(label), label, members: xps.length, topMembers: xps.map((xp, i) => mockMember(`${label}-${i}`, xp)),
});
const mockGroupsAll = [
  mockSchool('Lycée Pétion', [900, 899, 898, 897, 896]),
  mockSchool('Collège Saint-Pierre', [700, 699, 698, 697, 696]),
  mockSchool('Institution Saint-Louis', [500, 499, 498, 497, 496]),
  mockSchool('Lycée de Jacmel', [300, 299, 298, 297, 296]),
  mockSchool('École Espoir', [120, 80]),
];
jest.mock('../../../hooks/useLeaderboard', () => ({
  useCollectives: () => ({ groups: mockGroupsAll, isLoading: false }),
  useLeaderboard: () => ({
    entries: [
      { id: 'x1', rank: 1, xp: 400, displayName: 'Ana', school: 'École Espoir' },
      { id: 'me', rank: 2, xp: 120, displayName: 'Moi', school: 'École Espoir' },
    ],
    myEntry: { id: 'me', rank: 2, xp: 120, displayName: 'Moi', school: 'École Espoir' },
    myRank: 2,
  }),
}));
jest.mock('../../../services/arenaService', () => ({ formatCountdown: () => '' }));
const mockChallenges: any = { challenges: [], played: [], unseen: [], open: [], markSeen: jest.fn() };
jest.mock('../../../hooks/useMyChallenges', () => ({ useMyChallenges: () => mockChallenges }));
const mockLists: any = { open: [], finished: [], mine: [] };
jest.mock('../../../services/tournoisService', () => ({
  listPublic: jest.fn((kind: string) => Promise.resolve(kind === 'open' ? mockLists.open : mockLists.finished)),
  listMine: jest.fn(() => Promise.resolve(mockLists.mine)),
  formatLabel: (f: string) => (f === 'live' ? 'En direct' : 'Manches'),
}));
jest.mock('../../../services/leaderboardService', () => ({ getGameRecords: jest.fn(() => Promise.resolve({})) }));
jest.mock('../../../services/notificationService', () => ({
  askForNotifications: jest.fn(() => Promise.resolve('granted')),
  getNotificationPermissionAction: jest.fn(() => Promise.resolve('granted')),
}));

import ArenaCompetitions, { seasonStages, timeLeftLabel } from '../ArenaCompetitions';
import { __resetReduceMotionForTests } from '../../../utils/motion';
import { __resetStoryProgressForTests } from '../../../hooks/useStoryProgress';

const textOf = (root: TestNode) => {
  const gather = (n: TestNode | string): string => (typeof n === 'string' ? n : (n.children || []).map(gather).join(''));
  return root.findAll((n) => n.type === Text).map(gather).join(' | ');
};
const byTestId = (root: TestNode, id: string) => root.findAll((n) => n.props?.testID === id && typeof n.type !== 'string');

async function render(extra: Record<string, unknown> = {}) {
  const handlers = { onPractice: jest.fn(), onDuel: jest.fn(), onMiniGames: jest.fn(), onOpenBoard: jest.fn(), ...extra };
  let tree: any;
  await act(async () => { tree = renderer.create(<ArenaCompetitions {...handlers} />); });
  await act(async () => { await Promise.resolve(); });
  return { tree, root: tree.root as TestNode, handlers };
}

const NOW = 1_000_000_000_000;
const t = (fr: string) => fr;

beforeEach(() => {
  jest.clearAllMocks();
  __resetReduceMotionForTests();
  __resetStoryProgressForTests();
  mockState.user = null;
  mockTrivia.profile = null;
  mockHub.primary = { kind: 'none' };
  mockHub.lastFinished = null;
  mockChallenges.played = [];
  mockLists.open = []; mockLists.finished = []; mockLists.mine = [];
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('ArenaCompetitions', () => {
  it('helpers word the time left and the stages from real data', () => {
    expect(timeLeftLabel(NOW + 3 * 86400000 + 5, NOW, t)).toBe('encore 3 jours');
    expect(timeLeftLabel(NOW + 5 * 3600000, NOW, t)).toBe('encore 5 h');
    expect(timeLeftLabel(NOW - 1, NOW, t)).toBeNull();
    expect(seasonStages('registration', t).current).toBe(0);
    expect(seasonStages('live', t).current).toBe(2);
    expect(seasonStages('final', t).current).toBe(3);
  });

  it('no championship: Tournoi privé is the focal, never an empty band, and not repeated in the rail', async () => {
    const { root, tree } = await render();
    expect(byTestId(root, 'comp-focal-room').length).toBeGreaterThan(0);
    expect(byTestId(root, 'comp-season-track').length).toBe(0);
    expect(byTestId(root, 'comp-room').length).toBe(0);
    const text = textOf(root);
    expect(text).toContain('Mode Histoire');
    expect(text).toContain('+20 XP');
    // Guest: no school of theirs; the forming school still shows with its real count.
    expect(byTestId(root, 'comp-my-school').length).toBe(0);
    expect(text).toContain('École Espoir');
    expect(text).toContain('2/5 joueurs');
    // No sample names from the mock-up.
    expect(text).not.toContain('Dudley');
    expect(text).not.toContain('Alexandre Pétion');
    tree.unmount();
  });

  it('an open championship leads the band with its schools, time left, gold action and season track', async () => {
    mockHub.primary = { kind: 'open', tournament: { id: 't1', title: 'Coupe des écoles', state: 'registration', startsAt: NOW + 4 * 86400000, doorsAt: NOW + 3 * 86400000 + 10, counts: { schools: 32, players: 200, qualifiedSchools: 10 } } };
    const { root, tree } = await render();
    const text = textOf(root);
    expect(text).toContain('Coupe des écoles');
    expect(text).toContain('32 écoles / encore 3 jours');
    expect(text).toContain('Participer');
    expect(byTestId(root, 'comp-season-track').length).toBeGreaterThan(0);
    expect(byTestId(root, 'comp-room').length).toBeGreaterThan(0);
    await act(() => { byTestId(root, 'comp-focal-champ')[0].props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('ArenaLobby', { tournamentId: 't1' });
    tree.unmount();
  });

  it('signed in: your school first with the shared status, and each tile goes somewhere real', async () => {
    mockState.user = { uid: 'me' };
    mockTrivia.profile = { leaderboard: { school: 'École Espoir', displayName: 'Moi' } };
    const { root, tree, handlers } = await render();
    const text = textOf(root);
    expect(byTestId(root, 'comp-my-school').length).toBeGreaterThan(0);
    expect(text).toContain('2/5 joueurs pour être classée');
    await act(() => { byTestId(root, 'comp-story')[0].props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('ArenaStory', undefined);
    await act(() => { byTestId(root, 'comp-duel')[0].props.onPress(); });
    expect(handlers.onDuel).toHaveBeenCalledTimes(1);
    await act(() => { byTestId(root, 'comp-my-school')[0].props.onPress(); });
    expect(handlers.onOpenBoard).toHaveBeenCalledWith('school');
    tree.unmount();
  });
});

describe('ArenaCompetitions — record and calendar (TF 66 item 4)', () => {
  it('scrolls the focal band (only the hub header is pinned, R7), your record, upcoming, your tournaments and past results from real data', async () => {
    mockState.user = { uid: 'me' };
    mockChallenges.played = [
      { code: 'A', challengerScore: 4, total: 5, opponent: { uid: 'o1', name: 'Daphné', score: 3 } },
      { code: 'B', challengerScore: 2, total: 5, opponent: { uid: 'o2', name: 'Jean', score: 5 } },
    ];
    mockLists.open = [{ id: 't1', title: 'Coupe NS4', format: 'live', state: 'scheduled', startsAt: NOW + 86400000, playerCount: 7 }];
    mockLists.finished = [{ id: 't2', title: 'Quiz du lundi', format: 'rounds', state: 'finished', startsAt: NOW - 86400000, playerCount: 4, winner: { uid: 'w', displayName: 'Ana' } }];
    mockLists.mine = [{ tid: 't3', title: 'Ma salle', format: 'live', startsAt: NOW - 3600000, role: 'creator' }];
    const { root, tree } = await render();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    // R7: the focal block scrolls (the hub pins only its title + segments).
    const scroll = byTestId(root, 'arena-competitions')[0];
    expect(scroll.findAll((n) => n.props?.testID === 'comp-band').length).toBeGreaterThan(0);
    expect(byTestId(root, 'comp-band').length).toBeGreaterThan(0);
    const text = textOf(root);
    expect(text).toContain('Ton bilan');
    expect(text).toContain('1/2');
    expect(text).toContain('défis gagnés');
    expect(text).toContain('Coupe NS4');
    expect(text).toContain('7 joueurs');
    expect(text).toContain('Ma salle');
    expect(text).toContain('Créé par toi');
    expect(text).toContain('Gagnant : Ana');
    tree.unmount();
  });

  it('a guest with no data sees no record and no fake results', async () => {
    const { root, tree } = await render();
    const text = textOf(root);
    expect(text).not.toContain('Ton bilan');
    expect(text).not.toContain('À venir');
    expect(text).not.toContain('Derniers résultats');
    tree.unmount();
  });

  it('signed in with nothing played: the zeroed record keeps its structure with one action, and the Défi du jour is under À venir (R7)', async () => {
    mockState.user = { uid: 'me' };
    const onDaily = jest.fn();
    const { root, tree, handlers } = await render({ onDaily });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const text = textOf(root);
    expect(text).toContain('Ton bilan');
    expect(text).toContain('0/0');
    expect(text).toContain('Lance ton premier défi');
    expect(text).toContain('À venir');
    expect(text).toContain('Défi du jour');
    expect(text).toContain('+50 XP');
    await act(() => { byTestId(root, 'comp-record-cta')[0].props.onPress(); });
    expect(handlers.onDuel).toHaveBeenCalledTimes(1);
    tree.unmount();
  });
});
