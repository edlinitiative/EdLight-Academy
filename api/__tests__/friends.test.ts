/**
 * Mes amis — server logic end to end on the in-memory Firestore, plus the
 * privacy filters as pure functions. The route's auth / identity binding is
 * covered in friendsRoute.test.ts.
 */
import { createHash } from 'node:crypto';
import { FakeDb } from './helpers/fakeFirestore';
import {
  canInvite, cancel, eraseFriendsAccount, findByCode, matchContacts, overview, ownContactHashes,
  rankSuggestions, removeFriend, respond, sendRequest, suggestions, updateSettings, FriendsError,
  blockStudent, unblockStudent, listBlocked, isBlockedEitherWay, nextSchoolKey,
  DECLINE_COOLDOWN_MS, SCHOOL_KEY_COOLDOWN_MS, type CandidateFacts, type FriendEvent,
} from '../_lib/friends';
import { contactHashInput, normalizeEmail, normalizePhone, MAX_HASHES_PER_CALL } from '../../shared/friends';

const NOW = 1_800_000_000_000;
const hash = (s: string) => createHash('sha256').update(contactHashInput(s)).digest('hex');

function student(db: FakeDb, uid: string, o: { alias?: string; school?: string; grade?: string; hidden?: boolean; fullName?: string } = {}) {
  db.store.set(`users/${uid}`, { full_name: o.fullName ?? `${uid[0].toUpperCase()}${uid.slice(1)} Secretname`, grade: o.grade ?? null, email: `${uid}@x.org` });
  db.store.set(`users/${uid}/gamification/profile`, { leaderboard: { optedIn: o.hidden ? false : true, displayName: o.alias ?? null, school: o.school ?? null } });
  db.store.set(`leaderboards/all-time/entries/${uid}`, { displayName: o.alias ?? null, school: o.school ?? null, hidden: !!o.hidden });
}

let db: any;
beforeEach(() => {
  db = new FakeDb();
  student(db, 'ana', { alias: 'Ana', school: 'Lycée Pétion', grade: 'NS4' });
  student(db, 'ben', { alias: 'Ben', school: 'Lycée Pétion', grade: 'NS4' });
  student(db, 'cam', { alias: 'Cam', school: 'Collège Canado', grade: 'NS3' });
});

const rand = (() => { let n = 0; return () => Array.from({ length: 8 }, (_, i) => (n++ * 7 + i * 3) % 251); })();

describe('overview and friend codes', () => {
  it('mints one stable 6-character code per student and shows only public fields', async () => {
    const a = await overview(db, 'ana', NOW);
    expect(a.code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect((await overview(db, 'ana', NOW)).code).toBe(a.code);
    expect(db.store.get(`friendCodes/${a.code}`)).toEqual({ uid: 'ana', createdAt: NOW });
    expect(a.settings).toEqual({ whoCanInvite: 'everyone', findableByContact: false, contactIdentifiers: 0 });
  });

  it('finds a student by exact code only, with alias + avatar + school and nothing else', async () => {
    const { code } = await overview(db, 'ben', NOW);
    const found = await findByCode(db, 'ana', code.toLowerCase());
    expect(found.match).toEqual({ uid: 'ben', alias: 'Ben', avatar: null, school: 'Lycée Pétion', relation: 'none', canInvite: true });
    expect(JSON.stringify(found)).not.toMatch(/Secretname|NS4|@x\.org/);
    expect((await findByCode(db, 'ana', 'ZZZZZZ')).match).toBeNull();
    expect((await findByCode(db, 'ben', code)).self).toBe(true);
    await expect(findByCode(db, 'ana', 'Ben')).rejects.toThrow(FriendsError);
  });

  it('never shows the school of a student hidden from the board (alias + avatar stay)', async () => {
    student(db, 'hid', { alias: 'Hid', school: 'Lycée Secret', hidden: true });
    const { code } = await overview(db, 'hid', NOW);
    const found = await findByCode(db, 'ana', code);
    expect(found.match).toMatchObject({ uid: 'hid', school: null });
    expect(JSON.stringify(found)).not.toMatch(/Lycée Secret/);
    // A student with no board entry at all (never earned XP) is not on the board either.
    student(db, 'new', { alias: 'Neo', school: 'Lycée Secret' });
    db.store.delete('leaderboards/all-time/entries/new');
    const n = await overview(db, 'new', NOW);
    expect((await findByCode(db, 'ana', n.code)).match?.school).toBeNull();
  });

  it('a hidden student still gets suggestions from their own school (server-side only)', async () => {
    student(db, 'hid', { alias: 'Hid', school: 'Lycée Pétion', hidden: true });
    const s = (await suggestions(db, 'hid', NOW)).suggestions;
    expect(s.map((x) => x.uid).sort()).toEqual(['ana', 'ben']);
    expect(s.every((x) => x.school === 'Lycée Pétion')).toBe(true);
  });

  it('falls back to the first name only when a student has no alias', async () => {
    student(db, 'dan', { fullName: 'Daniel Pierre Jean' });
    const { code } = await overview(db, 'dan', NOW);
    expect((await findByCode(db, 'ana', code)).match?.alias).toBe('Daniel');
  });
});

describe('requests', () => {
  it('send → accept creates the friendship on both sides', async () => {
    expect(await sendRequest(db, 'ana', 'ben', 'code', NOW)).toEqual({ outcome: 'sent' });
    const b = await overview(db, 'ben', NOW);
    expect(b.incoming.map((r) => r.uid)).toEqual(['ana']);
    expect((await overview(db, 'ana', NOW)).outgoing.map((r) => r.uid)).toEqual(['ben']);
    await respond(db, 'ben', b.incoming[0].id, true, NOW + 1);
    expect((await overview(db, 'ana', NOW)).friends.map((f) => f.uid)).toEqual(['ben']);
    expect((await overview(db, 'ben', NOW)).friends.map((f) => f.uid)).toEqual(['ana']);
    expect(db.store.get('users/ana/friends/ben')).toEqual({ since: NOW + 1, via: 'code' });
    expect(await sendRequest(db, 'ana', 'ben', 'code', NOW)).toEqual({ outcome: 'already_friends' });
  });

  it('only the addressee can accept; the sender or a stranger gets not_found', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await expect(respond(db, 'ana', 'ana_ben', true, NOW)).rejects.toThrow('not_found');
    await expect(respond(db, 'cam', 'ana_ben', true, NOW)).rejects.toThrow('not_found');
    expect(db.store.has('users/ana/friends/ben')).toBe(false);
  });

  it('sending to someone who already asked you accepts their request', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    expect(await sendRequest(db, 'ben', 'ana', 'suggestion', NOW)).toEqual({ outcome: 'accepted' });
    expect(db.store.has('users/ben/friends/ana')).toBe(true);
  });

  it('a decline is silent and blocks re-sending for 30 days', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await respond(db, 'ben', 'ana_ben', false, NOW);
    expect(await sendRequest(db, 'ana', 'ben', 'code', NOW + 1000)).toEqual({ outcome: 'sent' });
    expect(db.store.get('friendRequests/ana_ben')?.status).toBe('declined');
    expect((await overview(db, 'ben', NOW)).incoming).toEqual([]);
    await sendRequest(db, 'ana', 'ben', 'code', NOW + DECLINE_COOLDOWN_MS + 1);
    expect(db.store.get('friendRequests/ana_ben')?.status).toBe('pending');
  });

  it('respects "Qui peut m\'inviter"', async () => {
    await updateSettings(db, 'ben', { whoCanInvite: 'nobody' }, NOW, async () => ({}));
    await expect(sendRequest(db, 'ana', 'ben', 'code', NOW)).rejects.toThrow('not_accepting');
    await updateSettings(db, 'ben', { whoCanInvite: 'school' }, NOW, async () => ({}));
    await expect(sendRequest(db, 'cam', 'ben', 'code', NOW)).rejects.toThrow('not_accepting');
    expect(await sendRequest(db, 'ana', 'ben', 'code', NOW)).toEqual({ outcome: 'sent' });
    await expect(updateSettings(db, 'ben', { whoCanInvite: 'friends-of-friends' }, NOW, async () => ({}))).rejects.toThrow('invalid_input');
  });

  it('cancel and remove clean up both sides', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await expect(cancel(db, 'ben', 'ana_ben')).rejects.toThrow('not_found');
    await cancel(db, 'ana', 'ana_ben');
    expect(db.store.has('friendRequests/ana_ben')).toBe(false);
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await respond(db, 'ben', 'ana_ben', true, NOW);
    await removeFriend(db, 'ben', 'ana');
    expect(db.store.has('users/ana/friends/ben') || db.store.has('users/ben/friends/ana')).toBe(false);
  });

  it('rejects unknown students and malformed ids', async () => {
    await expect(sendRequest(db, 'ana', 'ghost', 'code', NOW)).rejects.toThrow('not_found');
    await expect(sendRequest(db, 'ana', '../users/ben', 'code', NOW)).rejects.toThrow('invalid_input');
    expect(await sendRequest(db, 'ana', 'ana', 'code', NOW)).toEqual({ outcome: 'self' });
  });
});

describe('suggestions (privacy)', () => {
  it('suggests schoolmates on the board and duel partners, never hidden students or strangers', async () => {
    student(db, 'eve', { alias: 'Eve', school: 'Lycée Pétion', hidden: true });
    student(db, 'fay', { alias: 'Fay', school: 'Lycée Pétion', grade: 'NS2' });
    db.store.set('challenges/C1', { challengerUid: 'ana', opponent: { uid: 'cam', score: 3 } });
    const { suggestions: s } = await suggestions(db, 'ana');
    expect(s.map((x) => [x.uid, x.reason])).toEqual([['cam', 'played'], ['ben', 'school'], ['fay', 'school']]);
    expect(JSON.stringify(s)).not.toMatch(/NS4|NS2|Secretname|grade/);
  });

  it('drops friends, pending requests and "nobody" students', async () => {
    student(db, 'fay', { alias: 'Fay', school: 'Lycée Pétion' });
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await updateSettings(db, 'fay', { whoCanInvite: 'nobody' }, NOW, async () => ({}));
    expect((await suggestions(db, 'ana')).suggestions).toEqual([]);
  });

  it('ranks same class first but labels it only as school', () => {
    const facts = new Map<string, CandidateFacts>([
      ['x', { exists: true, onBoard: true, schoolKey: 'k', grade: 'NS1', whoCanInvite: 'everyone' }],
      ['y', { exists: true, onBoard: true, schoolKey: 'k', grade: 'NS4', whoCanInvite: 'everyone' }],
      ['z', { exists: true, onBoard: true, schoolKey: 'other', grade: 'NS4', whoCanInvite: 'school' }],
    ]);
    const out = rankSuggestions({ uid: 'me', schoolKey: 'k', grade: 'NS4' },
      [{ uid: 'x', played: false, sameSchoolSource: true }, { uid: 'y', played: false, sameSchoolSource: true }, { uid: 'z', played: true, sameSchoolSource: false }],
      facts, new Set());
    expect(out).toEqual([{ uid: 'y', reason: 'school' }, { uid: 'x', reason: 'school' }]);
  });

  it('canInvite', () => {
    expect(canInvite('everyone', null, null)).toBe(true);
    expect(canInvite('school', 'a', 'a')).toBe(true);
    expect(canInvite('school', null, null)).toBe(false);
    expect(canInvite('school', 'a', 'b')).toBe(false);
    expect(canInvite('nobody', 'a', 'a')).toBe(false);
  });
});

describe('contact matching', () => {
  const verified = async () => ({ email: 'Ben@X.org', emailVerified: true, phoneNumber: '+50937123456' });

  it('indexes only verified identifiers, and only after opt-in', async () => {
    expect(ownContactHashes({ email: 'a@x.org', emailVerified: false })).toEqual([]);
    expect(ownContactHashes({ email: 'a@x.org', emailVerified: true })).toEqual([hash('a@x.org')]);
    const settings = await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    expect(settings).toEqual({ whoCanInvite: 'everyone', findableByContact: true, contactIdentifiers: 2 });
    expect(db.store.get(`contactIndex/${hash('ben@x.org')}`)).toEqual({ uid: 'ben', updatedAt: NOW });
  });

  it('returns opted-in matches only, and stores none of the uploaded hashes', async () => {
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    const before = [...db.store.keys()].sort();
    const uploaded = [hash(normalizePhone('3712-3456')!), hash(normalizeEmail('cam@x.org')!), 'not-a-hash'];
    const { matches } = await matchContacts(db, 'ana', uploaded);
    expect(matches).toEqual([{ uid: 'ben', alias: 'Ben', avatar: null, school: 'Lycée Pétion', relation: 'none' }]);
    // The only new doc is ana's own profile carrying her trusted school key.
    expect([...db.store.keys()].filter((k) => k !== 'friendProfiles/ana').sort()).toEqual(before);
    expect(Object.keys(db.store.get('friendProfiles/ana')).sort()).toEqual(['schoolKey', 'schoolKeySetAt']);
    expect(JSON.stringify([...db.store.values()])).not.toContain(uploaded[1]);
  });

  it('never matches yourself, "Personne", or anyone blocked in either direction', async () => {
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    expect((await matchContacts(db, 'ben', [hash('ben@x.org')])).matches).toEqual([]);
    await blockStudent(db, 'ana', 'ben', NOW);
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([]);
    await unblockStudent(db, 'ana', 'ben');
    await updateSettings(db, 'ben', { whoCanInvite: 'nobody' }, NOW, verified);
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([]);
  });

  it('a student hidden from the classement who opted in is matched without their school', async () => {
    student(db, 'ben', { alias: 'Ben', school: 'Lycée Pétion', hidden: true });
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([expect.objectContaining({ uid: 'ben', school: null })]);
  });

  it('caps one call at MAX_HASHES_PER_CALL and rejects a non-list', async () => {
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    const filler = Array.from({ length: MAX_HASHES_PER_CALL }, (_, i) => hash(`x${i}@x.org`));
    expect((await matchContacts(db, 'ana', [...filler, hash('ben@x.org')])).matches).toEqual([]);
    expect((await matchContacts(db, 'ana', [...filler.slice(1), hash('ben@x.org')])).matches).toHaveLength(1);
    await expect(matchContacts(db, 'ana', 'abc')).rejects.toThrow('invalid_input');
  });

  it('opting out removes the index at once', async () => {
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, verified);
    await updateSettings(db, 'ben', { findableByContact: false }, NOW, verified);
    expect([...db.store.keys()].some((k) => k.startsWith('contactIndex/'))).toBe(false);
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([]);
  });

  it('a stale index row never outs someone whose opt-in is gone', async () => {
    db.store.set(`contactIndex/${hash('ben@x.org')}`, { uid: 'ben' });
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([]);
  });

  it('rejects a non-array body', async () => {
    await expect(matchContacts(db, 'ana', 'abc')).rejects.toThrow('invalid_input');
  });
});

it('account deletion erases both sides, requests, code and contact index', async () => {
  const { code } = await overview(db, 'ben', NOW);
  await updateSettings(db, 'ben', { findableByContact: true }, NOW, async () => ({ email: 'ben@x.org', emailVerified: true }));
  await sendRequest(db, 'ana', 'ben', 'code', NOW);
  await respond(db, 'ben', 'ana_ben', true, NOW);
  await sendRequest(db, 'ben', 'cam', 'code', NOW);
  await respond(db, 'cam', 'ben_cam', false, NOW);
  expect(db.store.has('friendCooldowns/ben_cam')).toBe(true);
  await blockStudent(db, 'ben', 'cam', NOW);
  await blockStudent(db, 'cam', 'ben', NOW);
  db.store.set('friendPushLog/ben_ana_request', { from: 'ben', to: 'ana', kind: 'request', at: NOW });
  await eraseFriendsAccount(db, 'ben');
  const left = [...db.store.keys()].filter((k) => /friend|contactIndex/i.test(k));
  // Only the other students' own profiles remain, and none of them mentions ben.
  expect(left.sort()).toEqual(['friendProfiles/ana', 'friendProfiles/cam']);
  expect(JSON.stringify(left.map((k) => db.store.get(k)))).not.toMatch(/ben/);
  expect(db.store.has(`friendCodes/${code}`)).toBe(false);
});

describe('blocking', () => {
  it('ends the friendship and every request both ways', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await respond(db, 'ben', 'ana_ben', true, NOW);
    await sendRequest(db, 'cam', 'ana', 'code', NOW);
    await blockStudent(db, 'ana', 'ben', NOW + 1);
    await blockStudent(db, 'ana', 'cam', NOW + 2);
    const o = await overview(db, 'ana', NOW);
    expect(o.friends).toEqual([]);
    expect(o.incoming).toEqual([]);
    expect((await overview(db, 'ben', NOW)).friends).toEqual([]);
    expect(db.store.has('friendRequests/cam_ana')).toBe(false);
    expect((await listBlocked(db, 'ana')).blocked.map((b) => [b.uid, b.alias])).toEqual([['cam', 'Cam'], ['ben', 'Ben']]);
  });

  it('the blocked student can no longer invite, find or be found, and is never told', async () => {
    const { code: anaCode } = await overview(db, 'ana', NOW);
    const { code: benCode } = await overview(db, 'ben', NOW);
    await blockStudent(db, 'ana', 'ben', NOW);
    await expect(sendRequest(db, 'ben', 'ana', 'code', NOW)).rejects.toThrow('not_accepting');
    await expect(sendRequest(db, 'ana', 'ben', 'code', NOW)).rejects.toThrow('blocked');
    expect((await findByCode(db, 'ben', anaCode)).match).toBeNull();
    expect((await findByCode(db, 'ana', benCode)).match).toMatchObject({ uid: 'ben', canInvite: false, blockedByMe: true });
    expect(await isBlockedEitherWay(db, 'ben', 'ana')).toBe(true);
    expect(await isBlockedEitherWay(db, 'ana', 'cam')).toBe(false);
  });

  it('is never suggested either way, nor matched from contacts', async () => {
    await blockStudent(db, 'ben', 'ana', NOW);
    expect((await suggestions(db, 'ana')).suggestions.map((s) => s.uid)).not.toContain('ben');
    expect((await suggestions(db, 'ben')).suggestions.map((s) => s.uid)).not.toContain('ana');
    await updateSettings(db, 'ben', { findableByContact: true }, NOW, async () => ({ email: 'ben@x.org', emailVerified: true }));
    expect((await matchContacts(db, 'ana', [hash('ben@x.org')])).matches).toEqual([]);
  });

  it('an old request from someone you blocked can not be accepted', async () => {
    await sendRequest(db, 'ben', 'ana', 'code', NOW);
    db.store.set('friendBlocks/ana_ben', { blocker: 'ana', blocked: 'ben', createdAt: NOW });
    await expect(respond(db, 'ana', 'ben_ana', true, NOW)).rejects.toThrow('not_found');
  });

  it('unblock lifts it without restoring the friendship', async () => {
    await sendRequest(db, 'ana', 'ben', 'code', NOW);
    await respond(db, 'ben', 'ana_ben', true, NOW);
    await blockStudent(db, 'ana', 'ben', NOW);
    await unblockStudent(db, 'ana', 'ben');
    expect((await listBlocked(db, 'ana')).blocked).toEqual([]);
    expect((await overview(db, 'ana', NOW)).friends).toEqual([]);
    expect((await sendRequest(db, 'ben', 'ana', 'code', NOW)).outcome).toBe('sent');
  });

  it('rejects blocking yourself or a malformed id', async () => {
    await expect(blockStudent(db, 'ana', 'ana', NOW)).rejects.toThrow('invalid_input');
    await expect(blockStudent(db, 'ana', 'a/b', NOW)).rejects.toThrow('invalid_input');
  });
});

describe('friend events (push hooks)', () => {
  it('fires "request" on a new request only, and "accepted" on accept', async () => {
    const events: FriendEvent[] = [];
    const notify = async (e: FriendEvent) => { events.push(e); };
    await sendRequest(db, 'ana', 'ben', 'code', NOW, notify);
    await sendRequest(db, 'ana', 'ben', 'code', NOW, notify); // already pending: silent
    await respond(db, 'ben', 'ana_ben', true, NOW, notify);
    await sendRequest(db, 'cam', 'ana', 'code', NOW, notify);
    await sendRequest(db, 'ana', 'cam', 'code', NOW, notify); // sending back = accepting
    expect(events).toEqual([
      { kind: 'request', from: 'ana', to: 'ben' },
      { kind: 'accepted', from: 'ben', to: 'ana' },
      { kind: 'request', from: 'cam', to: 'ana' },
      { kind: 'accepted', from: 'ana', to: 'cam' },
    ]);
  });

  it('a failing notifier never fails the request', async () => {
    const r = await sendRequest(db, 'ana', 'ben', 'code', NOW, async () => { throw new Error('push down'); });
    expect(r.outcome).toBe('sent');
  });
});

describe('security review fixes', () => {
  describe('block snapshots (no PII lookup through "Bloqués")', () => {
    it('blocking an arbitrary uid stores and lists no card, even for a hidden "Personne" student', async () => {
      student(db, 'zed', { alias: 'Zed', school: 'Lycée Secret', hidden: true });
      await updateSettings(db, 'zed', { whoCanInvite: 'nobody' }, NOW, async () => ({}));
      expect(await blockStudent(db, 'ana', 'zed', NOW)).toEqual({ ok: true });
      expect(db.store.get('friendBlocks/ana_zed')).toEqual({ blocker: 'ana', blocked: 'zed', createdAt: NOW, card: null });
      const { blocked } = await listBlocked(db, 'ana');
      expect(blocked).toEqual([{ uid: 'zed', alias: null, avatar: null, school: null, blockedAt: NOW }]);
      expect(JSON.stringify(blocked)).not.toMatch(/Zed|Secret/);
    });

    it('a friend or a request either way snapshots the full card at block time, never a live lookup', async () => {
      await sendRequest(db, 'cam', 'ana', 'code', NOW);
      await blockStudent(db, 'ana', 'cam', NOW);
      // cam changes alias and school later: the list keeps what ana saw.
      student(db, 'cam', { alias: 'Nouveau', school: 'Autre École' });
      expect((await listBlocked(db, 'ana')).blocked).toEqual([{ uid: 'cam', alias: 'Cam', avatar: null, school: 'Collège Canado', blockedAt: NOW }]);
    });

    it('a friend code the caller resolved snapshots the card; a wrong code does not', async () => {
      student(db, 'zed', { alias: 'Zed', school: 'Lycée Secret' });
      await updateSettings(db, 'zed', { whoCanInvite: 'nobody' }, NOW, async () => ({}));
      const { code } = await overview(db, 'zed', NOW);
      await blockStudent(db, 'ana', 'zed', NOW, 'ZZZZZZ');
      expect(db.store.get('friendBlocks/ana_zed').card).toBeNull();
      await unblockStudent(db, 'ana', 'zed');
      await blockStudent(db, 'ana', 'zed', NOW, code);
      expect(db.store.get('friendBlocks/ana_zed').card).toEqual({ alias: 'Zed', avatar: null, school: 'Lycée Secret' });
    });

    it('a current suggestion snapshots the suggested card', async () => {
      await blockStudent(db, 'ana', 'ben', NOW); // ben is a schoolmate on the board
      expect(db.store.get('friendBlocks/ana_ben').card).toEqual({ alias: 'Ben', avatar: null, school: 'Lycée Pétion' });
    });

    it('a shared duel snapshots only the name the duel published, never the school', async () => {
      student(db, 'zed', { alias: 'Zed', school: 'Lycée Secret', hidden: true });
      await updateSettings(db, 'zed', { whoCanInvite: 'nobody' }, NOW, async () => ({}));
      db.store.set('challenges/C1', { challengerUid: 'zed', challengerName: 'Zed Z.', opponent: { uid: 'ana', name: 'Ana', score: 2 } });
      await blockStudent(db, 'ana', 'zed', NOW);
      expect(db.store.get('friendBlocks/ana_zed').card).toEqual({ alias: 'Zed Z.', avatar: null, school: null });
    });

    it('re-blocking keeps the first snapshot', async () => {
      await sendRequest(db, 'cam', 'ana', 'code', NOW);
      await blockStudent(db, 'ana', 'cam', NOW);
      await blockStudent(db, 'ana', 'cam', NOW + 5);
      expect(db.store.get('friendBlocks/ana_cam')).toMatchObject({ createdAt: NOW, card: { alias: 'Cam' } });
    });

    it('a legacy block doc without a card lists no card', async () => {
      db.store.set('friendBlocks/ana_cam', { blocker: 'ana', blocked: 'cam', createdAt: NOW });
      expect((await listBlocked(db, 'ana')).blocked).toEqual([{ uid: 'cam', alias: null, avatar: null, school: null, blockedAt: NOW }]);
    });
  });

  describe('"Mon école" authorizes on the server-written school key', () => {
    it('editing leaderboard.school to the target school does not pass a school-only policy', async () => {
      await updateSettings(db, 'ben', { whoCanInvite: 'school' }, NOW, async () => ({}));
      await overview(db, 'cam', NOW); // cam's trusted key: Collège Canado
      student(db, 'cam', { alias: 'Cam', school: 'Lycée Pétion' }); // client-side edit
      await expect(sendRequest(db, 'cam', 'ben', 'code', NOW + 1000)).rejects.toThrow('not_accepting');
      expect(db.store.get('friendProfiles/cam').schoolKey).not.toBe(db.store.get('friendProfiles/ben').schoolKey);
      // After the cooldown the move is honoured.
      expect(await sendRequest(db, 'cam', 'ben', 'code', NOW + SCHOOL_KEY_COOLDOWN_MS + 1)).toEqual({ outcome: 'sent' });
    });

    it('a target with no trusted key is never reachable through "Mon école"', async () => {
      db.store.set('friendProfiles/ben', { code: 'ABCDEF', whoCanInvite: 'school', findableByContact: false, contactHashes: [] });
      await expect(sendRequest(db, 'ana', 'ben', 'code', NOW)).rejects.toThrow('not_accepting');
    });

    it('nextSchoolKey: first set, same, cooldown, then change; clearing never resets', () => {
      const D = SCHOOL_KEY_COOLDOWN_MS;
      expect(nextSchoolKey({ schoolKey: null, setAt: 0 }, 'a', 5)).toEqual({ schoolKey: 'a', setAt: 5, changed: true });
      expect(nextSchoolKey({ schoolKey: 'a', setAt: 5 }, 'a', 9)).toEqual({ schoolKey: 'a', setAt: 5, changed: false });
      expect(nextSchoolKey({ schoolKey: 'a', setAt: 5 }, 'b', 5 + D - 1)).toEqual({ schoolKey: 'a', setAt: 5, changed: false });
      expect(nextSchoolKey({ schoolKey: 'a', setAt: 5 }, 'b', 5 + D)).toEqual({ schoolKey: 'b', setAt: 5 + D, changed: true });
      expect(nextSchoolKey({ schoolKey: 'a', setAt: 5 }, null, 5 + D)).toEqual({ schoolKey: 'a', setAt: 5, changed: false });
    });

    it('suggestions and contact matches use the trusted keys too', async () => {
      await updateSettings(db, 'ben', { whoCanInvite: 'school', findableByContact: true }, NOW, async () => ({ email: 'ben@x.org', emailVerified: true }));
      await overview(db, 'cam', NOW);
      student(db, 'cam', { alias: 'Cam', school: 'Lycée Pétion' });
      expect((await suggestions(db, 'cam', NOW + 1)).suggestions.map((s) => s.uid)).not.toContain('ben');
      expect((await matchContacts(db, 'cam', [hash('ben@x.org')], NOW + 1)).matches).toEqual([]);
      expect((await matchContacts(db, 'ana', [hash('ben@x.org')], NOW + 1)).matches.map((m) => m.uid)).toEqual(['ben']);
    });
  });

  describe('decline cooldown survives remove / block / unblock', () => {
    it('block then unblock by the sender does not reset the 30 days', async () => {
      await sendRequest(db, 'ana', 'ben', 'code', NOW);
      await respond(db, 'ben', 'ana_ben', false, NOW);
      expect(db.store.get('friendCooldowns/ana_ben')).toEqual({ from: 'ana', to: 'ben', until: NOW + DECLINE_COOLDOWN_MS });
      await blockStudent(db, 'ana', 'ben', NOW + 1);
      await unblockStudent(db, 'ana', 'ben');
      expect(db.store.has('friendRequests/ana_ben')).toBe(false);
      expect(await sendRequest(db, 'ana', 'ben', 'code', NOW + 2)).toEqual({ outcome: 'sent' });
      expect(db.store.has('friendRequests/ana_ben')).toBe(false); // silent: nothing reached ben
      expect((await overview(db, 'ben', NOW)).incoming).toEqual([]);
      await sendRequest(db, 'ana', 'ben', 'code', NOW + DECLINE_COOLDOWN_MS);
      expect(db.store.get('friendRequests/ana_ben')?.status).toBe('pending');
    });

    it('removeFriend is not_found without a friendship and never deletes a declined request', async () => {
      await sendRequest(db, 'ana', 'ben', 'code', NOW);
      await respond(db, 'ben', 'ana_ben', false, NOW);
      await expect(removeFriend(db, 'ana', 'ben')).rejects.toThrow('not_found');
      expect(db.store.get('friendRequests/ana_ben')?.status).toBe('declined');
      expect(await sendRequest(db, 'ana', 'ben', 'code', NOW + 1)).toEqual({ outcome: 'sent' });
      expect(db.store.get('friendRequests/ana_ben')?.status).toBe('declined');
      await expect(removeFriend(db, 'ana', 'ana')).rejects.toThrow('invalid_input');
    });

    it('removeFriend still ends a real friendship on both sides', async () => {
      await sendRequest(db, 'ana', 'ben', 'code', NOW);
      await respond(db, 'ben', 'ana_ben', true, NOW);
      expect(await removeFriend(db, 'ana', 'ben')).toEqual({ ok: true });
      expect(db.store.has('users/ana/friends/ben') || db.store.has('users/ben/friends/ana') || db.store.has('friendRequests/ana_ben')).toBe(false);
    });
  });
});
