import { createHash } from 'crypto';
import { hashContactCards, hasContactsPermission, importContacts, contactsImportAvailable, __resetContactsModuleForTests } from '../contactsImport';
import { ownContactHashes } from '../../../../api/_lib/friends';

jest.mock('../friendsService', () => ({ matchContactHashes: jest.fn() }));
const mockNative = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: (n: string) => mockNative(n) }));
const mockPackage = jest.fn(() => ({ getContactsAsync: jest.fn(), Fields: {} }));
jest.mock('expo-contacts', () => mockPackage());
const sha = async (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

it('hashes exactly what the server indexes (phone E.164 + lower-cased email)', async () => {
  const server = ownContactHashes({ email: 'ana@x.org', emailVerified: true, phoneNumber: '+50937123456' });
  const phone = await hashContactCards([{ phones: ['37 12 34 56'], emails: ['  ANA@x.org '] }], sha);
  expect(new Set(phone)).toEqual(new Set(server));
});

it('dedupes and drops junk', async () => {
  const out = await hashContactCards([{ phones: ['3712 3456', '+509 3712-3456', 'n/a'] }, { emails: ['bad', 'b@c.co'] }], sha);
  expect(out).toHaveLength(2);
  expect(out.every((h) => /^[0-9a-f]{64}$/.test(h))).toBe(true);
});

it('is unavailable, without even loading the package, in a binary without the native module', () => {
  __resetContactsModuleForTests();
  mockNative.mockReturnValue(null);
  expect(contactsImportAvailable()).toBe(false);
  expect(mockNative).toHaveBeenCalledWith('ExpoContacts');
  expect(mockPackage).not.toHaveBeenCalled();
});

it('never throws if the native lookup does', () => {
  __resetContactsModuleForTests();
  mockNative.mockImplementation(() => { throw new Error('nope'); });
  expect(contactsImportAvailable()).toBe(false);
});

it('is available when the native module is there', () => {
  __resetContactsModuleForTests();
  mockNative.mockReturnValue({});
  expect(contactsImportAvailable()).toBe(true);
});

const fake = (data: unknown[], status = 'granted') => ({
  requestPermissionsAsync: jest.fn(async () => ({ status })),
  getPermissionsAsync: jest.fn(async () => ({ status })),
  getContactsAsync: jest.fn(async () => ({ data: data as any })),
  Fields: { PhoneNumbers: 'p', Emails: 'e' },
});

it('asks for emails only and sends hashes only: no names, no numbers', async () => {
  const contacts = fake([{ name: 'Marie Secret', phoneNumbers: [{ number: '3712 3456' }] }, { name: 'Jo', emails: [{ email: 'jo@x.org' }] }]);
  const match = jest.fn(async (_hashes: string[]) => ({ matches: [{ uid: 'u1', alias: 'Jo', avatar: null, school: null, relation: 'none' as const }] }));
  const r = await importContacts({ contacts, digest: sha, match });
  expect(contacts.getContactsAsync).toHaveBeenCalledWith({ fields: ['e'] });
  expect(r).toEqual({ status: 'ok', matches: [expect.objectContaining({ uid: 'u1' })], scanned: 2 });
  expect(match.mock.calls[0][0]).toEqual(await hashContactCards([{ emails: ['jo@x.org'] }], sha));
  expect(JSON.stringify(match.mock.calls)).not.toMatch(/Marie|Secret|3712|jo@x/);
});

it('reads nothing when permission is refused', async () => {
  const contacts = fake([], 'denied');
  expect(await importContacts({ contacts, digest: sha })).toEqual({ status: 'denied' });
  expect(contacts.getContactsAsync).not.toHaveBeenCalled();
  expect(await hasContactsPermission(contacts)).toBe(false);
  expect(await importContacts({ contacts: null })).toEqual({ status: 'unavailable' });
});

it('chunks, keeps partial matches, and reports a first-call failure as an error', async () => {
  const contacts = fake(Array.from({ length: 401 }, (_, i) => ({ emails: [{ email: `e${i}@x.org` }] })));
  const match = jest.fn()
    .mockResolvedValueOnce({ matches: [{ uid: 'u1' }] })
    .mockRejectedValueOnce(Object.assign(new Error(), { code: 'rate_limit' }));
  expect(await importContacts({ contacts, digest: sha, match })).toMatchObject({ status: 'ok', matches: [{ uid: 'u1' }] });
  expect(match.mock.calls.map((c) => c[0].length)).toEqual([400, 1]);
  match.mockReset().mockRejectedValue(Object.assign(new Error(), { code: 'offline' }));
  expect(await importContacts({ contacts, digest: sha, match })).toEqual({ status: 'error', code: 'offline' });
});
