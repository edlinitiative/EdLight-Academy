import React from 'react';
import { Text, Pressable } from 'react-native';
import useStore from '../../contexts/store';
import FriendsScreen from '../FriendsScreen';
import FriendsHeaderButton from '../../components/friends/FriendsHeaderButton';
import FriendsProfileRow from '../../components/friends/FriendsProfileRow';
import { useFriends } from '../../hooks/useFriends';
import { answerFriendRequest, sendFriendRequest, findFriendByCode } from '../../services/friendsService';
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }), useRoute: () => ({ params: {} }), NavigationContext: require('react').createContext(undefined) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: null }, db: {} }));
jest.mock('../../services/telemetry', () => ({ trackEvent: jest.fn() }));
jest.mock('../../hooks/useFriends', () => ({ useFriends: jest.fn() }));
jest.mock('../../services/friendsService', () => {
  const actual = jest.requireActual('../../services/friendsService');
  return { ...actual, answerFriendRequest: jest.fn(async () => ({ ok: true })), sendFriendRequest: jest.fn(async () => ({ outcome: 'sent' })), findFriendByCode: jest.fn(), shareFriendInvite: jest.fn() };
});
jest.mock('../../services/contactsImport', () => ({ contactsImportAvailable: () => false, importContacts: jest.fn() }));
jest.mock('../../components/ui/Avatar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/illustrations/IllustrationTile', () => ({ __esModule: true, default: () => null }));
jest.setTimeout(60000);

const card = (uid: string, alias: string, school: string | null = 'Lycée Pétion') => ({ uid, alias, avatar: null, school });
const overview = {
  code: 'K7M2QX',
  friends: [{ ...card('ben', 'Ben'), since: 1 }],
  incoming: [{ ...card('ana', 'Ana'), id: 'ana_me', createdAt: 2 }],
  outgoing: [],
  settings: { whoCanInvite: 'everyone', findableByContact: false, contactIdentifiers: 0 },
};
const state = (over: any = {}) => ({ signedIn: true, data: overview, loading: false, failed: false, suggestions: [{ ...card('cam', 'Cam'), reason: 'played' }], suggestionsLoading: false, pendingCount: 1, friendCount: 1, refresh: jest.fn(async () => undefined), ...over });
const texts = (view: any) => view.root.findAllByType(Text).map((n: any) => [].concat(n.props.children).join('')).join('\n');
const press = (view: any, label: string) => view.root.findAll((n: any) => n.props?.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();

beforeEach(() => { jest.clearAllMocks(); useStore.setState({ user: { uid: 'me', name: 'Moi' }, language: 'fr' } as any); (useFriends as jest.Mock).mockReturnValue(state()); });

it('shows requests, my code, friends with Défier, and suggestions — public fields only', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  const all = texts(view);
  expect(all).toContain('Demandes reçues');
  expect(all).toContain('K7M2QX');
  expect(all).toContain('Vous avez joué un défi / Lycée Pétion');
  await act(async () => { press(view, 'Accepter'); });
  expect(answerFriendRequest).toHaveBeenCalledWith('ana_me', true);
  await act(async () => { press(view, 'Défier Ben'); });
  expect(mockNavigate).toHaveBeenCalledWith('Main', expect.objectContaining({ screen: 'Trivia', params: expect.objectContaining({ intent: 'challenge', friend: { uid: 'ben', alias: 'Ben' } }) }));
  await act(async () => view.unmount());
});

it('adds a friend by exact code', async () => {
  (findFriendByCode as jest.Mock).mockResolvedValue({ match: { ...card('dan', 'Dan'), relation: 'none', canInvite: true } });
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  const input = view.root.findAll((n: any) => n.props?.accessibilityLabel === 'Code ami de ton ami' && n.props.onChangeText)[0];
  await act(async () => { input.props.onChangeText('k7m-2qx'); });
  await act(async () => { input.props.onSubmitEditing(); });
  expect(findFriendByCode).toHaveBeenCalledWith('K7M2QX');
  expect(texts(view)).toContain('Dan');
  const add = view.root.findAll((n: any) => n.props?.accessibilityLabel === 'Ajouter' && typeof n.props.onPress === 'function');
  await act(async () => { add[0].props.onPress(); });
  expect(sendFriendRequest).toHaveBeenCalledWith('dan', 'code');
  await act(async () => view.unmount());
});

it('hides empty sections and shows one action when there are no friends', async () => {
  (useFriends as jest.Mock).mockReturnValue(state({ data: { ...overview, friends: [], incoming: [] }, suggestions: [], pendingCount: 0, friendCount: 0 }));
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  const all = texts(view);
  expect(all).not.toContain('Demandes reçues');
  expect(all).not.toContain('Suggestions');
  expect(all).not.toContain('Tes contacts'); // no expo-contacts in this build
  expect(all).toContain('Ajoute tes amis pour vous défier.');
  await act(async () => view.unmount());
});

it('header icon carries the pending badge; Profil row shows the count', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<><FriendsHeaderButton /><FriendsProfileRow /></>); });
  expect(texts(view)).toContain('Mes amis (1)');
  expect(texts(view)).toContain('1 demande en attente');
  const btn = view.root.findAll((n: any) => n.props?.testID === 'friends-header-button' && n.props.onPress)[0];
  expect(btn.props.accessibilityLabel).toBe('Mes amis, 1 demande');
  await act(async () => { btn.props.onPress(); });
  expect(mockNavigate).toHaveBeenCalledWith('Friends');
  (useFriends as jest.Mock).mockReturnValue(state({ signedIn: false }));
  await act(async () => { view.update(<><FriendsHeaderButton /><FriendsProfileRow /></>); });
  expect(texts(view)).toBe('');
  await act(async () => view.unmount());
});
