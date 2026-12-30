/** shared/friends.ts — normalization the app and the server must agree on, and the rules. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  contactHashInput, contactIdentifiers, friendCodeFromBytes, isContactHash, normalizeEmail,
  normalizeFriendCode, normalizePhone, cleanInvitePolicy,
} from '../../shared/friends';

describe('normalizePhone (E.164, Haiti default)', () => {
  it.each([
    ['3712 3456', '+50937123456'],
    ['37-12-34-56', '+50937123456'],
    ['+509 3712 3456', '+50937123456'],
    ['00509 37 12 34 56', '+50937123456'],
    ['50937123456', '+50937123456'],
    ['(617) 555-0134', '+16175550134'],
    ['1 617 555 0134', '+16175550134'],
    ['+33 6 12 34 56 78', '+33612345678'],
  ])('%s → %s', (raw, e164) => expect(normalizePhone(raw)).toBe(e164));

  it.each(['', '123', 'abc', '+0123456789', '0612345678', '+1234567890123456'])('rejects %p', (raw) => expect(normalizePhone(raw)).toBeNull());
});

it('normalizeEmail', () => {
  expect(normalizeEmail('  Ana.P@Gmail.COM ')).toBe('ana.p@gmail.com');
  expect(normalizeEmail('nope')).toBeNull();
  expect(normalizeEmail('a b@c.d')).toBeNull();
});

it('hashes a domain-separated string', () => {
  expect(contactHashInput('+50937123456')).toBe('edlight-contacts-v1:+50937123456');
  expect(isContactHash('a'.repeat(64))).toBe(true);
  expect(isContactHash('A'.repeat(64))).toBe(false);
});

it('collects a card\'s identifiers once', () => {
  expect(contactIdentifiers({ phones: ['3712 3456', '+509 37123456', 'x'], emails: ['A@b.co', 'a@b.co'] })).toEqual(['+50937123456', 'a@b.co']);
});

it('friend codes', () => {
  const code = friendCodeFromBytes([0, 1, 2, 30, 31, 255, 9, 9]);
  expect(code).toHaveLength(6);
  expect(normalizeFriendCode(code.toLowerCase().replace(/(...)/, '$1-'))).toBe(code);
  expect(normalizeFriendCode('ABC0EF')).toBeNull();
  expect(normalizeFriendCode('ABCDE')).toBeNull();
  expect(cleanInvitePolicy('school')).toBe('school');
  expect(cleanInvitePolicy('anyone')).toBe('everyone');
});

it('firestore.rules: friend data is never client-writable and lookups are server-only', () => {
  const rules = readFileSync(join(__dirname, '../../firestore.rules'), 'utf8');
  const block = (name: string) => {
    const i = rules.indexOf(`match /${name}`);
    expect(i).toBeGreaterThan(-1);
    const next = rules.indexOf('match /', i + 7);
    return rules.slice(i, next === -1 ? undefined : next);
  };
  expect(block('friends/{friendUid}')).toMatch(/allow write: if false/);
  expect(block('friends/{friendUid}')).toMatch(/request\.auth\.uid == userId/);
  expect(block('friendRequests/{requestId}')).toMatch(/allow write: if false/);
  expect(block('friendRequests/{requestId}')).toMatch(/resource\.data\.from == request\.auth\.uid \|\| resource\.data\.to == request\.auth\.uid/);
  expect(block('friendProfiles/{uid}')).toMatch(/allow write: if false/);
  expect(block('friendCodes/{code}')).toMatch(/allow read, write: if false/);
  expect(block('contactIndex/{hash}')).toMatch(/allow read, write: if false/);
});
