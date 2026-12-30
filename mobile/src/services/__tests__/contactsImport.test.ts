import { createHash } from 'crypto';
import { hashContactCards, importContacts, contactsImportAvailable, __resetContactsModuleForTests } from '../contactsImport';
import { ownContactHashes } from '../../../../api/_lib/friends';

jest.mock('../friendsService', () => ({ matchContactHashes: jest.fn() }));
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

it('is unavailable in a build without expo-contacts', () => {
  __resetContactsModuleForTests();
  expect(contactsImportAvailable()).toBe(false);
});

it('sends hashes only, chunked, and never names', async () => {
  const contacts = {
    requestPermissionsAsync: async () => ({ status: 'granted' }),
    getPermissionsAsync: async () => ({ status: 'granted' }),
    getContactsAsync: async () => ({ data: [{ name: 'Marie Secret', phoneNumbers: [{ number: '3712 3456' }] }, { name: 'Jo', emails: [{ email: 'jo@x.org' }] }] as any }),
    Fields: { PhoneNumbers: 'p', Emails: 'e' },
  };
  const match = jest.fn(async (hashes: string[]) => ({ matches: [{ uid: 'u1', alias: 'Jo', avatar: null, school: null, relation: 'none' as const }] }));
  const r = await importContacts({ contacts, digest: sha, match });
  expect(r).toEqual({ status: 'ok', matches: [expect.objectContaining({ uid: 'u1' })], scanned: 2 });
  const sent = JSON.stringify(match.mock.calls);
  expect(sent).not.toMatch(/Marie|Secret|3712|jo@x/);
  expect(await importContacts({ contacts: { ...contacts, requestPermissionsAsync: async () => ({ status: 'denied' }) }, digest: sha, match })).toEqual({ status: 'denied' });
  expect(await importContacts({ contacts: null })).toEqual({ status: 'unavailable' });
});
