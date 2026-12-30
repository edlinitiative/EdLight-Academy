/**
 * Tournois entre amis: a finished tournament shows results, never the last
 * question; a live question takes the whole screen with the answers and the
 * primary at the bottom; the landing is two doors.
 */
import React from 'react';
import { Text } from 'react-native';

jest.setTimeout(30000);

const renderer: any = require('react-test-renderer');
const { act } = renderer;

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
// Only its date chip helper is used here; the module pulls in Firestore.
jest.mock('../../components/arena/ArenaCompetitions', () => ({ calendarParts: () => null }));
jest.mock('expo-status-bar', () => ({ setStatusBarStyle: jest.fn() }));
const mockParams: any = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn(), canGoBack: () => true }),
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: () => undefined,
  useIsFocused: () => true,
  NavigationContext: require('react').createContext(undefined),
}));
const mockState: any = { language: 'fr', user: { uid: 'u1' }, grade: null };
jest.mock('../../contexts/store', () => {
  const useStore: any = (sel: (s: any) => any) => sel(mockState);
  useStore.getState = () => mockState;
  return { __esModule: true, default: useStore };
});
jest.mock('../../hooks/useTrivia', () => ({ useTrivia: () => ({ profile: null }) }));
jest.mock('../../components/arena/arenaMotion', () => ({
  arenaCue: jest.fn(),
  arenaMotion: () => ({ podium: () => undefined }),
  useBoardMoves: () => ({}),
}));
const mockRoom: any = {};
jest.mock('../../services/tournoisService', () => ({
  listPublic: () => Promise.resolve([]),
  listMine: () => Promise.resolve([]),
  tick: () => Promise.resolve(null),
  watchTournament: (_: string, cb: any) => { cb(mockRoom.tournament, null); return () => undefined; },
  watchLive: (_: string, cb: any) => { cb(mockRoom.live); return () => undefined; },
  watchStandings: (_: string, cb: any) => { cb(mockRoom.board); return () => undefined; },
  watchRoster: (_: string, cb: any) => { cb([{ uid: 'u1' }]); return () => undefined; },
  watchMatches: (_: string, cb: any) => { cb([]); return () => undefined; },
  formatLabel: () => 'En direct',
  errorMessage: (e: string) => e,
  shareUrl: () => 'https://x',
}));

import TournoisScreen from '../arena/TournoisScreen';

const QUESTION = { q: 'Arrondi au centième ?', qHt: 'Awondi ?', options: ['3,2', '3,15', '3,142', '3,14'] };
function room(state: string) {
  mockRoom.tournament = { id: 't1', title: 'Trophée', state, format: 'live', questionCount: 10, secondsPerQuestion: 20, startsAt: 0, maxPlayers: 500, teamRule: 'solo', gameMode: 'independent', visibility: 'public', creatorUid: 'u2', schemaVersion: 1 };
  mockRoom.live = { phase: 'question', index: 0, question: QUESTION, opensAt: Date.now(), closesAt: Date.now() + 20000, revealUntil: 0, questionCount: 10 };
  mockRoom.board = { final: state === 'finished', total: 1, teams: [], namedTeams: [], rows: [{ uid: 'u1', displayName: 'Ted', points: 900, rank: 1 }] };
}
async function render(tournamentId?: string) {
  mockParams.tournamentId = tournamentId;
  let tree: any;
  await act(async () => { tree = renderer.create(<TournoisScreen />); });
  return tree;
}
const textOf = (tree: any) => {
  const gather = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(gather).join('') : (n.children || []).map(gather).join(''));
  return tree.root.findAll((n: any) => n.type === Text).map(gather).join(' | ');
};
const has = (tree: any, id: string) => tree.root.findAll((n: any) => n.props?.testID === id).length > 0;

it('a finished tournament shows the results and no question', async () => {
  room('finished');
  const tree = await render('t1');
  const text = textOf(tree);
  expect(text).toContain('Résultats du tournoi');
  expect(text).not.toContain(QUESTION.q);
  expect(text).not.toContain('Valider la réponse');
  expect(text).not.toContain('Partager l’invitation');
  expect(text).not.toContain('1/500');
  expect(text).not.toContain('Arène /');
  act(() => tree.unmount());
});

it('a live question puts the answers at the bottom and the primary in the footer', async () => {
  room('running');
  const tree = await render('t1');
  expect(has(tree, 'play-answers')).toBe(true);
  expect(has(tree, 'play-footer')).toBe(true);
  const text = textOf(tree);
  expect(text.indexOf(QUESTION.q)).toBeLessThan(text.indexOf('A. 3,2'));
  expect(text.indexOf('A. 3,2')).toBeLessThan(text.indexOf('Valider la réponse'));
  act(() => tree.unmount());
});

it('the landing offers two doors and no PIN field until the join page opens', async () => {
  const tree = await render(undefined);
  expect(has(tree, 'tournois-create')).toBe(true);
  expect(has(tree, 'tournois-join-open')).toBe(true);
  expect(has(tree, 'tournois-pin')).toBe(false);
  await act(async () => { tree.root.findAll((n: any) => n.props?.testID === 'tournois-join-open' && n.props.onPress)[0].props.onPress(); });
  expect(has(tree, 'tournois-pin')).toBe(true);
  act(() => tree.unmount());
});
