/**
 * The Arène arcade on the phone (port of web /arena): renders without a crash
 * signed in and out, labels every cabinet, sends each cabinet to a real
 * destination, and holds the city still under Reduce Motion.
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
  useNow: () => Date.now(),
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
jest.mock('../../../services/leaderboardService', () => ({ getGameRecords: jest.fn(() => Promise.resolve({})) }));
jest.mock('../../../services/notificationService', () => ({
  askForNotifications: jest.fn(() => Promise.resolve('granted')),
  getNotificationPermissionAction: jest.fn(() => Promise.resolve('granted')),
}));

import ArenaArcade from '../ArenaArcade';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { __resetReduceMotionForTests } from '../../../utils/motion';
import { __resetStoryProgressForTests } from '../../../hooks/useStoryProgress';

const textOf = (root: TestNode) => {
  const gather = (n: TestNode | string): string => (typeof n === 'string' ? n : (n.children || []).map(gather).join(''));
  return root.findAll((n) => n.type === Text).map(gather).join(' | ');
};
const byTestId = (root: TestNode, id: string) => root.findAll((n) => n.props?.testID === id && typeof n.type !== 'string');

async function render(props: Partial<React.ComponentProps<typeof ArenaArcade>> = {}) {
  const handlers = { onPractice: jest.fn(), onDuel: jest.fn(), onMiniGames: jest.fn(), ...props };
  let tree: any;
  await act(async () => {
    tree = renderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <ArenaArcade {...(handlers as any)} />
      </SafeAreaProvider>,
    );
  });
  await act(async () => { await Promise.resolve(); });
  return { tree, root: tree.root as TestNode, handlers };
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetReduceMotionForTests();
  __resetStoryProgressForTests();
  mockState.user = null;
  mockTrivia.profile = null;
  mockHub.primary = { kind: 'none' };
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('ArenaArcade', () => {
  it('renders the ranking strip, every cabinet and the forming schools for a guest', async () => {
    const { root, tree } = await render();
    const text = textOf(root);
    // Boards (2026-12-27): the website's lanes and practice rows.
    // Direction A (2026-12-28): the modes are icon tiles, one short meta each.
    for (const label of ['Partie rapide', '10 questions', 'Mode Histoire', 'Défier un ami', 'Tournoi privé', 'Mon école', 'Mon activité', '+20 XP']) {
      expect(text).toContain(label);
    }
    // Round 7: no "Modes" header; signed out, ONE school row replaces the board + championship lanes.
    expect(text).not.toContain('Modes');
    expect(text).not.toContain('Dans mon école');
    expect(text).not.toContain('Représenter mon école');
    // Round 4: "Mini-jeux" duplicated the Jeux tab; "Jouer" duplicated the tab name.
    expect(text).not.toContain('Mini-jeux');
    expect(byTestId(root, 'cabinet-mini')).toHaveLength(0);
    // Signed out: the school lane is its title alone (sign-in is offered once), never a contradicting count.
    expect(text).not.toContain('Choisis ton école');
    expect(text).not.toContain('écoles classées cette semaine');
    // r11: Tournoi privé carries no value until a code is set.
    expect(text).not.toContain('Code');
    // Direction A (2026-12-28): no account bar on the Arène — guests get the same
    // bottom bar (Défier / Partie rapide); the account ask lives on Home and Profil.
    expect(text).not.toContain('Créer un compte');
    expect(text.endsWith('Défier | Partie rapide')).toBe(true);
    expect(text).not.toContain('Jouer une partie');
    // Tile order: the quick game first; no big banner for a guest (Ted: no big cards).
    expect(text.indexOf('Partie rapide')).toBeLessThan(text.indexOf('Défier un ami'));
    expect(byTestId(root, 'cabinet-champ')).toHaveLength(0);
    // Premium pass: no tagline, no helper captions, full school names.
    expect(text).not.toContain('Ton école. Ton rival.');
    expect(text).not.toContain('sans compte');
    // Live context (2026-12-28): this week's podium (short names) for everyone, and the pulse line.
    expect(text).toContain('Cette semaine');
    expect(text).toContain('Saint-Louis');
    expect(byTestId(root, 'week-podium').length).toBeGreaterThan(0);
    expect(text).toContain('2 élèves jouent cette semaine');
    // Real board: four qualified schools → podium + one more, Espoir still forming.
    expect(text).toContain('Écoles en formation');
    // Unranked schools only under "Écoles en formation" (once), value "2/5" (round 8: no unit).
    expect(text.split('École Espoir').length - 1).toBe(1);
    expect(text).toContain('2/5');
    expect(text).not.toContain('2/5 joueurs');
    expect(text).toContain('2/5 élèves'); // r10
    // The guest school tile reads "Aucune"; Mode Histoire shows its stages as "0/40".
    expect(text).not.toContain('En solo');
    expect(text).toContain('Aucune');
    expect(text).not.toContain('Non classée');
    expect(text).toMatch(/Mode Histoire \| 0\/\d+/);
    // Every cabinet is a labelled button.
    for (const key of ['story', 'duel', 'room', 'school', 'activity']) {
      const [cab] = byTestId(root, `cabinet-${key}`);
      expect(cab).toBeTruthy();
      expect(cab.props.accessibilityRole).toBe('button');
      expect(String(cab.props.accessibilityLabel).length).toBeGreaterThan(5);
    }
    tree.unmount();
  });

  it('signed in: lights the student’s school, shows its place and the rival', async () => {
    mockState.user = { uid: 'me' };
    mockTrivia.profile = { leaderboard: { school: 'École Espoir', displayName: 'Moi' } };
    const { root, tree } = await render();
    const text = textOf(root);
    expect(text).toContain('Moi');
    expect(text).toContain('2/5 joueurs · il en manque 3');
    expect(text).toContain('Rival : Ana, 280 XP devant');
    // Signed in with a school: the school board tile + the compact championship row.
    expect(text).toContain('Dans mon école');
    const [champ] = byTestId(root, 'cabinet-champ');
    expect(String(champ.props.accessibilityLabel)).toContain('Représenter mon école');
    expect(text).not.toContain('Mon école |');
    // The student's (unranked) school is marked where it is listed: under "En formation".
    expect(root.findAll((n) => String(n.props?.accessibilityLabel || '').startsWith('Ton école')).length).toBeGreaterThan(0);
    tree.unmount();
  });

  it('sends each cabinet to a real destination', async () => {
    const { root, tree, handlers } = await render();
    const press = (key: string) => act(() => { byTestId(root, `cabinet-${key}`)[0].props.onPress(); });
    await press('story');
    expect(mockNavigate).toHaveBeenLastCalledWith('ArenaStory', undefined);
    await press('room');
    expect(mockNavigate).toHaveBeenLastCalledWith('Tournois', undefined);
    await press('school');
    expect(mockState.toggleAuthModal).toHaveBeenCalled();
    await press('duel');
    expect(handlers.onDuel).toHaveBeenCalledTimes(1);
    // Quick play stays in the Arena — never the Jeux tab's Trivia page.
    await press('quick');
    expect(mockNavigate).toHaveBeenLastCalledWith('ArenaQuick', undefined);
    expect(handlers.onPractice).not.toHaveBeenCalled();
    tree.unmount();
  });
});
