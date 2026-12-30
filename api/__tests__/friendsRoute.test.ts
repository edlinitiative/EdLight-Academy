/** POST /api/friends — identity binding, dispatch, errors, rate-limit buckets. */
const mockAuth = jest.fn(), mockLimit = jest.fn(), mockSend = jest.fn(), mockSettings = jest.fn(), mockGetUser = jest.fn();
jest.mock('../_lib/requireAuth', () => ({ requireAuth: (...a: unknown[]) => mockAuth(...a) }));
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => ({}), getAuthAdmin: () => ({ getUser: (...a: unknown[]) => mockGetUser(...a) }) }));
jest.mock('../_lib/rateLimit', () => ({ checkRateLimit: (...a: unknown[]) => mockLimit(...a) }));
jest.mock('../_lib/friends', () => {
  const actual = jest.requireActual('../_lib/friends');
  return { ...actual, sendRequest: (...a: unknown[]) => mockSend(...a), updateSettings: (...a: unknown[]) => mockSettings(...a) };
});
import handler from '../friends';
import { FriendsError } from '../_lib/friends';

async function call(body: any, method = 'POST') {
  const out: any = {};
  const res: any = { setHeader: jest.fn(), status: (s: number) => { out.status = s; return res; }, json: (d: unknown) => { out.body = d; } };
  await handler({ method, body } as any, res);
  return out;
}
beforeEach(() => { jest.clearAllMocks(); mockAuth.mockResolvedValue('caller'); mockLimit.mockResolvedValue({ allowed: true }); });

it('takes the acting student from the token, never from the body', async () => {
  mockSend.mockResolvedValue({ outcome: 'sent' });
  expect((await call({ action: 'send', uid: 'target', from: 'victim', via: 'suggestion' })).status).toBe(200);
  expect(mockSend).toHaveBeenCalledWith(expect.anything(), 'caller', 'target', 'suggestion', expect.any(Number), expect.any(Function));
});

it('stops when auth fails, and only accepts POST', async () => {
  mockAuth.mockResolvedValue(null);
  await call({ action: 'overview' });
  expect(mockLimit).not.toHaveBeenCalled();
  mockAuth.mockResolvedValue('caller');
  expect((await call({}, 'GET')).status).toBe(405);
});

it('maps errors to statuses', async () => {
  mockSend.mockRejectedValue(new FriendsError('not_accepting'));
  expect(await call({ action: 'send', uid: 't' })).toEqual({ status: 403, body: { error: 'not_accepting' } });
  mockSend.mockRejectedValue(new FriendsError('blocked'));
  expect(await call({ action: 'send', uid: 't' })).toEqual({ status: 403, body: { error: 'blocked' } });
  mockSend.mockRejectedValue(new FriendsError('limit'));
  expect((await call({ action: 'send', uid: 't' })).status).toBe(409);
  mockSend.mockRejectedValue(new Error('boom'));
  expect(await call({ action: 'send', uid: 't' })).toEqual({ status: 503, body: { error: 'unavailable' } });
  expect((await call({ action: 'nope' })).status).toBe(400);
});

it('meters contact lookups on their own daily bucket and code lookups on theirs', async () => {
  mockLimit.mockResolvedValue({ allowed: false });
  expect((await call({ action: 'contacts', hashes: [] })).status).toBe(429);
  expect(mockLimit).toHaveBeenLastCalledWith('caller', 'friends-contacts');
  await call({ action: 'find', code: 'ABCDEF' });
  expect(mockLimit).toHaveBeenLastCalledWith('caller', 'friends-find');
});

it('reads the opt-in identity from the verified auth record', async () => {
  mockGetUser.mockResolvedValue({ email: 'a@b.org', emailVerified: true, phoneNumber: undefined });
  mockSettings.mockImplementation(async (_db, _uid, _body, _now, load) => load());
  const out = await call({ action: 'settings', findableByContact: true, email: 'someone-else@b.org' });
  expect(out.body).toEqual({ email: 'a@b.org', emailVerified: true, phoneNumber: null });
  expect(mockGetUser).toHaveBeenCalledWith('caller');
});

it('refuses a contact lookup without auth: nothing is metered or read', async () => {
  mockAuth.mockResolvedValue(null);
  await call({ action: 'contacts', hashes: ['a'.repeat(64)] });
  expect(mockLimit).not.toHaveBeenCalled();
});
