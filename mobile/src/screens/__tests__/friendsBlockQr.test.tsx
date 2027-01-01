/** Mes amis: the QR on "Ton code ami", the friend-row menu (Bloquer), "Refuser et bloquer", and Réglages › Bloqués. */
import React from 'react';
import { Text, Alert, ActionSheetIOS } from 'react-native';
import useStore from '../../contexts/store';
import FriendsScreen from '../FriendsScreen';
import FriendsPrivacySection from '../../components/friends/FriendsPrivacySection';
import { useFriends, useBlockedStudents } from '../../hooks/useFriends';
import { answerFriendRequest, blockStudent, unblockStudent } from '../../services/friendsService';
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockQr = jest.fn();
jest.mock('react-native-qrcode-svg', () => ({ __esModule: true, default: (p: any) => { mockQr(p); return null; } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }), useRoute: () => ({ params: {} }), NavigationContext: require('react').createContext(undefined) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: null }, db: {} }));
jest.mock('../../services/telemetry', () => ({ trackEvent: jest.fn() }));
jest.mock('../../hooks/useFriends', () => ({ useFriends: jest.fn(), useBlockedStudents: jest.fn() }));
jest.mock('../../services/friendsService', () => {
  const actual = jest.requireActual('../../services/friendsService');
  return { ...actual, answerFriendRequest: jest.fn(async () => ({ ok: true })), blockStudent: jest.fn(async () => ({ ok: true })), unblockStudent: jest.fn(async () => ({ ok: true })), shareFriendInvite: jest.fn() };
});
jest.mock('../../services/contactsImport', () => ({ contactsImportAvailable: () => false, importContacts: jest.fn() }));
jest.mock('../../components/ui/Avatar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/illustrations/IllustrationTile', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/school/SchoolTopPrivacyRow', () => ({ __esModule: true, default: () => null }));
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(async () => undefined), setQueryData: jest.fn() }) }));
jest.setTimeout(60000);

const card = (uid: string, alias: string, school: string | null = 'Lycée Pétion') => ({ uid, alias, avatar: null, school });
const overview = {
  code: 'K7M2QX',
  friends: [{ ...card('ben', 'Ben'), since: 1 }],
  incoming: [{ ...card('ana', 'Ana'), id: 'ana_me', createdAt: 2 }],
  outgoing: [],
  settings: { whoCanInvite: 'everyone', findableByContact: false, contactIdentifiers: 0 },
};
const refresh = jest.fn(async () => undefined);
const texts = (view: any) => view.root.findAllByType(Text).map((n: any) => [].concat(n.props.children).join('')).join('\n');
const byLabel = (view: any, label: string) => view.root.findAll((n: any) => n.props?.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

let sheet: jest.SpyInstance, alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  useStore.setState({ user: { uid: 'me', name: 'Moi' }, language: 'fr' } as any);
  (useFriends as jest.Mock).mockReturnValue({ signedIn: true, data: overview, loading: false, failed: false, suggestions: [], suggestionsLoading: false, pendingCount: 1, friendCount: 1, refresh });
  (useBlockedStudents as jest.Mock).mockReturnValue({ blocked: [{ ...card('zoe', 'Zoé'), blockedAt: 3 }], loading: false, failed: false, refetch: jest.fn() });
  sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

it('shows my code as a QR of the https invite link, enlarged on tap', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  expect(mockQr).toHaveBeenCalledWith(expect.objectContaining({ value: 'https://academy.edlight.org/amis/K7M2QX', size: 128 }));
  await act(async () => { byLabel(view, 'Agrandir mon QR code ami').props.onPress(); });
  expect(mockQr).toHaveBeenCalledWith(expect.objectContaining({ value: 'https://academy.edlight.org/amis/K7M2QX', size: 216 }));
  expect(texts(view)).toContain('Ton ami le scanne avec son appareil photo.');
  await act(async () => view.unmount());
});

it('friend menu → Bloquer asks first, then blocks', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  await act(async () => { byLabel(view, 'Options pour Ben').props.onPress(); });
  const [opts, pick] = sheet.mock.calls[0];
  expect(opts.options).toEqual(['Défier', 'Retirer de mes amis', 'Bloquer', 'Annuler']);
  expect(opts.destructiveButtonIndex).toEqual([2]);
  await act(async () => { pick(2); });
  expect(alert.mock.calls[0][0]).toBe('Bloquer Ben ?');
  const confirm = alert.mock.calls[0][2].find((b: any) => b.text === 'Bloquer');
  await act(async () => { await confirm.onPress(); });
  expect(blockStudent).toHaveBeenCalledWith('ben');
  expect(refresh).toHaveBeenCalled();
  await act(async () => view.unmount());
});

it('Refuser offers "Refuser et bloquer"', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<FriendsScreen />); });
  await act(async () => { byLabel(view, 'Refuser').props.onPress(); });
  const [opts, pick] = sheet.mock.calls[0];
  expect(opts.options).toEqual(['Refuser', 'Refuser et bloquer', 'Annuler']);
  await act(async () => { pick(0); });
  expect(answerFriendRequest).toHaveBeenCalledWith('ana_me', false);
  await act(async () => { sheet.mock.calls[0][1](1); });
  const confirm = alert.mock.calls[0][2].find((b: any) => b.text === 'Bloquer');
  await act(async () => { await confirm.onPress(); });
  expect(blockStudent).toHaveBeenCalledWith('ana');
  await act(async () => view.unmount());
});

it('Réglages › Confidentialité lists Bloqués with Débloquer', async () => {
  let view: any;
  await act(async () => { view = renderer.create(<FriendsPrivacySection />); });
  expect(texts(view)).toContain('Bloqués');
  expect(texts(view)).not.toContain('Zoé');
  await act(async () => { byLabel(view, 'Bloqués, 1').props.onPress(); });
  expect(texts(view)).toContain('Zoé');
  await act(async () => { await byLabel(view, 'Débloquer Zoé').props.onPress(); });
  expect(unblockStudent).toHaveBeenCalledWith('zoe');
  await act(async () => view.unmount());
});
