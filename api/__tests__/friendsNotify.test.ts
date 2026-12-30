/** Mes amis pushes: copy, opt-out, the per-pair daily cap, deep link. Push sender mocked. */
import { FakeDb } from './helpers/fakeFirestore';

jest.mock('../_lib/expoPush', () => ({ sendExpoPushToUser: jest.fn() }));
import { friendNotifier, friendPushCopy, FRIEND_PUSH_WINDOW_MS } from '../_lib/friendsNotify';

const NOW = 1_800_000_000_000;
let db: any;
let send: jest.Mock;
let clock = NOW;
const notify = () => friendNotifier(db, () => clock, send);

beforeEach(() => {
  db = new FakeDb();
  clock = NOW;
  send = jest.fn().mockResolvedValue({ sent: 1 });
  db.store.set('users/ana', { full_name: 'Ana Secret', expoPushTokens: ['ExponentPushToken[a]'] });
  db.store.set('leaderboards/all-time/entries/ana', { displayName: 'Ana', hidden: false });
  db.store.set('users/ana/gamification/profile', { leaderboard: { optedIn: true, displayName: 'Ana' } });
  db.store.set('users/ben', { full_name: 'Ben Secret', expoPushTokens: ['ExponentPushToken[b]'], language: 'fr' });
});

it('pushes the recipient in tu, with the sender alias and the Mes amis deep link', async () => {
  await notify()({ kind: 'request', from: 'ana', to: 'ben' });
  expect(send).toHaveBeenCalledWith('ben', {
    title: 'Nouvelle demande d’ami',
    body: 'Ana veut être ton ami sur EdLight.',
    data: { type: 'friends', event: 'request', url: 'edlight://amis' },
  });
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/Secret/);
});

it('speaks Kreyòl to a Kreyòl student, and says who accepted', async () => {
  db.store.set('users/ben', { expoPushTokens: ['ExponentPushToken[b]'], prefs: { language: 'ht' } });
  await notify()({ kind: 'accepted', from: 'ana', to: 'ben' });
  expect(send.mock.calls[0][1]).toMatchObject({ title: 'Ana aksepte demann ou' });
  expect(friendPushCopy('accepted', 'Ana', false).title).toBe('Ana a accepté ta demande');
  expect(friendPushCopy('request', null, true).body).toBe('Yon elèv vle vin zanmi ou sou EdLight.');
});

it('sends at most one push per sender → recipient per kind per day', async () => {
  const n = notify();
  await n({ kind: 'request', from: 'ana', to: 'ben' });
  await n({ kind: 'request', from: 'ana', to: 'ben' });
  clock = NOW + FRIEND_PUSH_WINDOW_MS - 1;
  await n({ kind: 'request', from: 'ana', to: 'ben' });
  expect(send).toHaveBeenCalledTimes(1);
  await n({ kind: 'accepted', from: 'ana', to: 'ben' }); // a different kind
  clock = NOW + FRIEND_PUSH_WINDOW_MS + 1;
  await n({ kind: 'request', from: 'ana', to: 'ben' });
  expect(send).toHaveBeenCalledTimes(3);
});

it('respects the friendUpdates opt-out and skips students with no device', async () => {
  db.store.set('users/ben/settings/notifications', { friendUpdates: false });
  await notify()({ kind: 'request', from: 'ana', to: 'ben' });
  db.store.set('users/cam', { expoPushTokens: [] });
  await notify()({ kind: 'request', from: 'ana', to: 'cam' });
  expect(send).not.toHaveBeenCalled();
  expect(db.store.has('friendPushLog/ana_ben_request')).toBe(false);
});

it('never throws when the push service fails', async () => {
  send.mockRejectedValue(new Error('expo down'));
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await expect(notify()({ kind: 'request', from: 'ana', to: 'ben' })).resolves.toBeUndefined();
});
