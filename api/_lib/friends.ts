/**
 * Friends ("Mes amis") — the server side of api/friends.ts.
 * ---------------------------------------------------------------------------
 * WHY API-MEDIATED, not client writes under Firestore rules:
 *  - Accepting a request writes into TWO students' trees at once
 *    (users/A/friends/B and users/B/friends/A). Rules can only let a client
 *    write another student's subcollection through cross-document getAfter()
 *    checks, which is brittle and has no transaction-level guarantee.
 *  - "Qui peut m'inviter" (everyone / my school / nobody) needs the TARGET's
 *    private setting and school, which the sender must never be able to read.
 *  - Contact matching must run against an index the client can't list, and
 *    the uploaded hashes must not be stored anywhere.
 * So every write goes through here (Admin SDK); rules give owners read access
 * to their own friend docs / requests and deny all client writes.
 *
 * Collections
 *   friendProfiles/{uid}        { code, whoCanInvite, findableByContact, contactHashes[], updatedAt,
 *                                 schoolKey, schoolKeySetAt }
 *                               owner may read (their settings), server writes.
 *                               `schoolKey` is the ONLY school "Mon école" invites
 *                               are authorized on: copied by the server from the
 *                               student's profile school, and changeable at most
 *                               once per SCHOOL_KEY_COOLDOWN_MS, so editing the
 *                               client-writable leaderboard.school can't hop
 *                               from school to school to reach "Mon école" students.
 *   friendCodes/{code}          { uid } — server only.
 *   contactIndex/{sha256}       { uid } — server only; only for opted-in students,
 *                               only for VERIFIED identifiers on their auth account.
 *   users/{uid}/friends/{fuid}  { since, via } — mutual, created on accept.
 *   friendRequests/{from_to}    { from, to, status, via, createdAt, updatedAt }
 *                               status: pending | declined | accepted.
 *   friendCooldowns/{from_to}   { from, to, until } — server only. Written on decline;
 *                               remove / block / unblock never touch it, so none of
 *                               them can reset the 30-day re-send cooldown.
 *   friendBlocks/{blocker_blocked} { blocker, blocked, createdAt, card } — server only.
 *                               `card` is a snapshot of what the blocker was
 *                               entitled to see when they blocked (null when they
 *                               had no relation), so "Bloqués" can never be used
 *                               to look up an arbitrary student.
 *                               Blocking ends the friendship and every request
 *                               both ways; while it stands neither student can
 *                               invite, suggest or match the other, and the
 *                               blocked one can't open the blocker's duels.
 *                               The blocked student is never told: to them it
 *                               reads like "n'accepte pas d'invitations".
 *
 * Privacy (minors): see shared/friends.ts. A card is alias + avatar + school;
 * a suggestion never says "same class"; a student who hid from the board is
 * never suggested by school; 'nobody' removes you from suggestions and
 * contact matches entirely.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { defaultAlias, isValidAlias } from '../../shared/alias';
import { schoolKey } from '../../shared/schools';
import { cleanAvatar } from '../../src/arena-art/avatars/avatarConfig';
import {
  cleanInvitePolicy, cleanVia, contactHashInput, friendCodeFromBytes, isContactHash, normalizeEmail,
  normalizeFriendCode, normalizePhone,
  DEFAULT_INVITE_POLICY, MAX_BLOCKS, MAX_FRIENDS, MAX_HASHES_PER_CALL, MAX_PENDING_OUTGOING,
  type BlockedEntry, type FriendEntry, type FriendRequestEntry, type FriendSuggestion, type FriendsOverview,
  type FriendVia, type InvitePolicy, type PublicFriendCard, type SendOutcome, type SuggestionReason,
} from '../../shared/friends';

type Db = Firestore;

export class FriendsError extends Error {
  constructor(public code: 'invalid_input' | 'not_found' | 'not_accepting' | 'limit' | 'forbidden' | 'blocked') {
    super(code);
  }
}

/** A declined request can't be re-sent for this long (the sender is not told). */
export const DECLINE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
/** The invite-trusted school (friendProfiles.schoolKey) changes at most this often. */
export const SCHOOL_KEY_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_SUGGESTIONS = 20;

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
export function cleanUid(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!SAFE_ID.test(s)) throw new FriendsError('invalid_input');
  return s;
}

const requestId = (from: string, to: string) => `${from}_${to}`;
const blockId = (blocker: string, blocked: string) => `${blocker}_${blocked}`;
const cooldownId = (from: string, to: string) => `${from}_${to}`;

/**
 * Something the other student may want to hear about (a push, see
 * friendsNotify.ts). Called after the write landed; a notifier must never
 * throw into the request, so callers swallow its errors too.
 */
export type FriendEvent = { kind: 'request' | 'accepted'; from: string; to: string };
export type FriendNotifier = (e: FriendEvent) => Promise<void>;
const noNotify: FriendNotifier = async () => undefined;
async function tell(notify: FriendNotifier, e: FriendEvent): Promise<void> {
  try { await notify(e); } catch { /* best-effort */ }
}

export function sha256Hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

// ─── Profiles & codes ───────────────────────────────────────────────────────

export interface FriendProfile {
  code: string;
  whoCanInvite: InvitePolicy;
  findableByContact: boolean;
  contactHashes: string[];
}

function profileFrom(data: Record<string, any> | undefined): FriendProfile | null {
  if (!data || typeof data.code !== 'string') return null;
  return {
    code: data.code,
    whoCanInvite: cleanInvitePolicy(data.whoCanInvite),
    findableByContact: data.findableByContact === true,
    contactHashes: Array.isArray(data.contactHashes) ? data.contactHashes.filter(isContactHash) : [],
  };
}

/** Read a profile WITHOUT creating one (other students' settings). */
async function readPolicy(db: Db, uid: string): Promise<{ whoCanInvite: InvitePolicy; findableByContact: boolean; contactHashes: string[]; schoolKey: string | null }> {
  const data = (await db.doc(`friendProfiles/${uid}`).get()).data();
  return {
    whoCanInvite: data ? cleanInvitePolicy(data.whoCanInvite) : DEFAULT_INVITE_POLICY,
    findableByContact: data?.findableByContact === true,
    contactHashes: Array.isArray(data?.contactHashes) ? data!.contactHashes.filter(isContactHash) : [],
    schoolKey: trustedKeyOf(data),
  };
}

/** The server-written school a profile doc carries (null when never set). */
function trustedKeyOf(data: Record<string, any> | undefined): string | null {
  return typeof data?.schoolKey === 'string' && data.schoolKey ? data.schoolKey : null;
}

/**
 * Pure: the trusted school key after seeing the student's current profile
 * school. First sighting sets it; a change only lands once the cooldown since
 * the last set has passed; clearing the profile school never clears it early
 * either (that would be a free reset). Unit-tested.
 */
export function nextSchoolKey(
  stored: { schoolKey: string | null; setAt: number },
  current: string | null,
  now: number,
): { schoolKey: string | null; setAt: number; changed: boolean } {
  if (!current || current === stored.schoolKey) return { ...stored, changed: false };
  if (stored.schoolKey && now - stored.setAt < SCHOOL_KEY_COOLDOWN_MS) return { ...stored, changed: false };
  return { schoolKey: current, setAt: now, changed: true };
}

/**
 * The caller's OWN trusted school key, synced from their profile school
 * (leaderboard.school, client-writable) under the change cooldown. Only ever
 * called for the signed-in student themself: another student's key is read,
 * never written, so nobody can set someone else's school.
 */
async function syncOwnSchoolKey(db: Db, uid: string, currentKey: string | null, now: number): Promise<string | null> {
  const ref = db.doc(`friendProfiles/${uid}`);
  const data = (await ref.get()).data();
  const stored = { schoolKey: trustedKeyOf(data), setAt: Number(data?.schoolKeySetAt) || 0 };
  const next = nextSchoolKey(stored, currentKey, now);
  if (next.changed) await ref.set({ schoolKey: next.schoolKey, schoolKeySetAt: next.setAt }, { merge: true });
  return next.schoolKey;
}

/** The caller's profile, minting their friend code on first use. */
export async function ensureProfile(db: Db, uid: string, now: number, rand: (n: number) => ArrayLike<number> = randomBytes): Promise<FriendProfile> {
  const ref = db.doc(`friendProfiles/${uid}`);
  const existing = profileFrom((await ref.get()).data());
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = friendCodeFromBytes(rand(8));
    try {
      return await db.runTransaction(async (tx: any) => {
        const snap = await tx.get(ref);
        const again = profileFrom(snap.data());
        if (again) return again;
        const prev = snap.data() || {};
        tx.create(db.doc(`friendCodes/${code}`), { uid, createdAt: now });
        const profile: FriendProfile = {
          code,
          whoCanInvite: cleanInvitePolicy(prev.whoCanInvite),
          findableByContact: false,
          contactHashes: [],
        };
        tx.set(ref, { ...profile, updatedAt: now }, { merge: true });
        return profile;
      });
    } catch (err) {
      // A code collision (ALREADY_EXISTS) retries with a new code; anything else is real.
      if (!/ALREADY_EXISTS|already exists/i.test(String((err as Error)?.message ?? err))) throw err;
    }
  }
  throw new Error('friend_code_exhausted');
}

// ─── Public cards ───────────────────────────────────────────────────────────

interface CardSource {
  card: PublicFriendCard;
  /** On the public board (not hidden): may be suggested by school. */
  onBoard: boolean;
  schoolKey: string | null;
  /** The student's own school, server-side only (their own suggestions query); never on a card when off the board. */
  schoolRaw: string | null;
  grade: string | null;
}

/**
 * What other students see: alias + avatar + school. The school only when the
 * student is on the public board (R7 privacy: a student hidden from the
 * classement never has their school shown, not to friends, code lookups,
 * contact matches or duel partners). The alias is the board
 * alias (unless hidden), else the alias they chose, else their first name —
 * the same rule the Arena and duels publish (shared/alias.ts). Never the
 * full name, class, email or phone.
 */
export async function cardSources(db: Db, uids: string[]): Promise<Map<string, CardSource>> {
  const out = new Map<string, CardSource>();
  const unique = [...new Set(uids)].filter((u) => SAFE_ID.test(u));
  if (!unique.length) return out;
  const refs = unique.flatMap((u) => [
    db.doc(`leaderboards/all-time/entries/${u}`),
    db.doc(`users/${u}`),
    db.doc(`users/${u}/gamification/profile`),
  ]);
  const snaps = await db.getAll(...refs);
  unique.forEach((uid, i) => {
    const entry = snaps[i * 3].data();
    const user = snaps[i * 3 + 1].data();
    const game = snaps[i * 3 + 2].data();
    if (!user && !entry && !game) return; // no such student
    const lb = (game?.leaderboard || {}) as Record<string, unknown>;
    const onBoard = !!entry && entry.hidden !== true && lb.optedIn !== false;
    let alias: string | null = null;
    if (onBoard && isValidAlias(entry!.displayName)) alias = String(entry!.displayName).slice(0, 40);
    else if (isValidAlias(lb.displayName)) alias = String(lb.displayName).slice(0, 40);
    else alias = defaultAlias(typeof user?.full_name === 'string' ? user.full_name : typeof user?.name === 'string' ? user.name : null);
    const schoolRaw = (typeof lb.school === 'string' && lb.school) || (onBoard && typeof entry!.school === 'string' && entry!.school) || null;
    out.set(uid, {
      card: { uid, alias, avatar: cleanAvatar(user?.avatar) ?? null, school: onBoard && schoolRaw ? String(schoolRaw).slice(0, 80) : null },
      onBoard,
      schoolKey: schoolRaw ? schoolKey(String(schoolRaw)) || null : null,
      schoolRaw: schoolRaw ? String(schoolRaw).slice(0, 80) : null,
      grade: typeof user?.grade === 'string' ? user.grade : null,
    });
  });
  return out;
}

// ─── Relations ──────────────────────────────────────────────────────────────

export type Relation = 'friend' | 'outgoing' | 'incoming' | 'none';

async function relationOf(db: Db, uid: string, other: string): Promise<Relation> {
  const [f, out, inc] = await db.getAll(
    db.doc(`users/${uid}/friends/${other}`),
    db.doc(`friendRequests/${requestId(uid, other)}`),
    db.doc(`friendRequests/${requestId(other, uid)}`),
  );
  if (f.exists) return 'friend';
  if (inc.exists && inc.data()?.status === 'pending') return 'incoming';
  if (out.exists && (out.data()?.status === 'pending' || out.data()?.status === 'declined')) return 'outgoing';
  return 'none';
}

// ─── Blocks ─────────────────────────────────────────────────────────────────

/** Has `a` blocked `b`, and has `b` blocked `a`? */
export async function blockState(db: Db, a: string, b: string): Promise<{ iBlocked: boolean; blockedMe: boolean }> {
  const [mine, theirs] = await db.getAll(db.doc(`friendBlocks/${blockId(a, b)}`), db.doc(`friendBlocks/${blockId(b, a)}`));
  return { iBlocked: mine.exists, blockedMe: theirs.exists };
}

/** Either way round — what duels and invites check. */
export async function isBlockedEitherWay(db: Db, a: string, b: string): Promise<boolean> {
  if (!SAFE_ID.test(a) || !SAFE_ID.test(b) || a === b) return false;
  const s = await blockState(db, a, b);
  return s.iBlocked || s.blockedMe;
}

/** Everyone `uid` blocked or was blocked by: excluded from suggestions and contact matches. */
async function blockedEitherWay(db: Db, uid: string): Promise<Set<string>> {
  const [mine, theirs] = await Promise.all([
    db.collection('friendBlocks').where('blocker', '==', uid).limit(MAX_BLOCKS).get(),
    db.collection('friendBlocks').where('blocked', '==', uid).limit(1000).get(),
  ]);
  return new Set<string>([
    ...mine.docs.map((d: any) => String(d.data().blocked)),
    ...theirs.docs.map((d: any) => String(d.data().blocker)),
  ]);
}

/** What a block doc stores about the blocked student (never their uid's lookup result). */
export type BlockCard = Pick<PublicFriendCard, 'alias' | 'avatar' | 'school'>;

const asBlockCard = (c: PublicFriendCard): BlockCard => ({ alias: c.alias, avatar: c.avatar, school: c.school });

/**
 * The card `uid` was entitled to see of `other` at block time, or null:
 *  - a friendship, or a friend request either way (any status): the API
 *    showed them the full card;
 *  - the friend code they typed (optional `code`), if it resolves to `other`
 *    and `other` hasn't blocked them (findByCode shows nobody otherwise);
 *  - a current suggestion: the full card, as suggestions() serves it;
 *  - a duel between them: only the alias + avatar the duel itself published,
 *    never the school.
 * Anything else (an arbitrary uid) stores no card, so "Bloqués" can't be used
 * to read a hidden or "Personne" student's alias / school.
 */
async function entitledBlockCard(db: Db, uid: string, other: string, codeRaw: unknown): Promise<BlockCard | null> {
  const [f, out, inc] = await db.getAll(
    db.doc(`users/${uid}/friends/${other}`),
    db.doc(`friendRequests/${requestId(uid, other)}`),
    db.doc(`friendRequests/${requestId(other, uid)}`),
  );
  const full = async () => {
    const c = (await cardSources(db, [other])).get(other);
    return c ? asBlockCard(c.card) : null;
  };
  if (f.exists || out.exists || inc.exists) return full();

  const code = codeRaw === undefined || codeRaw === null || codeRaw === '' ? null : normalizeFriendCode(codeRaw);
  if (code) {
    const owner = (await db.doc(`friendCodes/${code}`).get()).data()?.uid;
    if (owner === other && !(await blockState(db, uid, other)).blockedMe) return full();
  }

  const { suggestions: sugg } = await suggestions(db, uid);
  const s = sugg.find((x) => x.uid === other);
  if (s) return asBlockCard(s);

  const [mine, theirs] = await Promise.all([
    db.collection('challenges').where('challengerUid', '==', uid).where('opponent.uid', '==', other).limit(1).get(),
    db.collection('challenges').where('challengerUid', '==', other).where('opponent.uid', '==', uid).limit(1).get(),
  ]);
  if (mine.docs.length) {
    const o = mine.docs[0].data()?.opponent ?? {};
    return { alias: isValidAlias(o.name) ? String(o.name).slice(0, 40) : null, avatar: cleanAvatar(o.avatar) ?? null, school: null };
  }
  if (theirs.docs.length) {
    const c = theirs.docs[0].data() ?? {};
    return { alias: isValidAlias(c.challengerName) ? String(c.challengerName).slice(0, 40) : null, avatar: cleanAvatar(c.challengerAvatar) ?? null, school: null };
  }
  return null;
}

/**
 * Block: ends the friendship and every request both ways, then records the
 * block with the snapshot card (see entitledBlockCard). Always succeeds the
 * same way whether or not a card could be stored. Decline cooldowns live in
 * friendCooldowns and are left alone.
 */
export async function blockStudent(db: Db, uid: string, otherRaw: unknown, now: number, codeRaw?: unknown): Promise<{ ok: true }> {
  const other = cleanUid(otherRaw);
  if (other === uid) throw new FriendsError('invalid_input');
  const ref = db.doc(`friendBlocks/${blockId(uid, other)}`);
  const prev = (await ref.get()).data();
  if (!prev) {
    const count = await db.collection('friendBlocks').where('blocker', '==', uid).count().get();
    if ((count.data().count ?? 0) >= MAX_BLOCKS) throw new FriendsError('limit');
  }
  // Re-blocking keeps the first snapshot (the relation is gone by then).
  const card: BlockCard | null = prev ? (prev.card ?? null) : await entitledBlockCard(db, uid, other, codeRaw);
  const batch = db.batch();
  batch.delete(db.doc(`users/${uid}/friends/${other}`));
  batch.delete(db.doc(`users/${other}/friends/${uid}`));
  batch.delete(db.doc(`friendRequests/${requestId(uid, other)}`));
  batch.delete(db.doc(`friendRequests/${requestId(other, uid)}`));
  batch.set(ref, { blocker: uid, blocked: other, createdAt: prev ? Number(prev.createdAt) || now : now, card });
  await batch.commit();
  return { ok: true };
}

export async function unblockStudent(db: Db, uid: string, otherRaw: unknown): Promise<{ ok: true }> {
  const other = cleanUid(otherRaw);
  await db.doc(`friendBlocks/${blockId(uid, other)}`).delete();
  return { ok: true };
}

/**
 * The caller's "Bloqués" list, newest first: only the card snapshot taken at
 * block time (never a live lookup, so it can't out a student who is hidden,
 * changed school or chose "Personne"). A deleted account still lists (so it
 * can be unblocked).
 */
export async function listBlocked(db: Db, uid: string): Promise<{ blocked: BlockedEntry[] }> {
  const snap = await db.collection('friendBlocks').where('blocker', '==', uid).limit(MAX_BLOCKS).get();
  const str = (v: unknown, n: number) => (typeof v === 'string' && v ? v.slice(0, n) : null);
  const rows: BlockedEntry[] = snap.docs.map((d: any) => {
    const data = d.data() ?? {};
    const c = (data.card && typeof data.card === 'object' ? data.card : {}) as Record<string, unknown>;
    return {
      uid: String(data.blocked),
      alias: isValidAlias(c.alias) ? str(c.alias, 40) : null,
      avatar: cleanAvatar(c.avatar) ?? null,
      school: str(c.school, 80),
      blockedAt: Number(data.createdAt) || 0,
    };
  }).filter((r: BlockedEntry) => SAFE_ID.test(r.uid));
  return { blocked: rows.sort((a, b) => b.blockedAt - a.blockedAt) };
}

// ─── Overview ───────────────────────────────────────────────────────────────

/** Mint / refresh the caller's trusted school key from their own profile school. */
async function refreshOwnSchoolKey(db: Db, uid: string, now: number): Promise<string | null> {
  const me = (await cardSources(db, [uid])).get(uid);
  return syncOwnSchoolKey(db, uid, me?.schoolKey ?? null, now);
}

export async function overview(db: Db, uid: string, now: number): Promise<FriendsOverview> {
  const profile = await ensureProfile(db, uid, now);
  await refreshOwnSchoolKey(db, uid, now);
  const [friendsSnap, inSnap, outSnap] = await Promise.all([
    db.collection(`users/${uid}/friends`).limit(MAX_FRIENDS).get(),
    db.collection('friendRequests').where('to', '==', uid).where('status', '==', 'pending').limit(100).get(),
    db.collection('friendRequests').where('from', '==', uid).where('status', '==', 'pending').limit(MAX_PENDING_OUTGOING).get(),
  ]);
  const friendDocs = friendsSnap.docs.map((d: any) => ({ uid: d.id, since: Number(d.data()?.since) || 0 }));
  const inc = inSnap.docs.map((d: any) => ({ id: d.id, uid: String(d.data().from), createdAt: Number(d.data().createdAt) || 0 }));
  // A declined request still reads "Envoyée" to its sender (silent decline),
  // but only pending ones are listed: declined ones age out of view.
  const out = outSnap.docs.map((d: any) => ({ id: d.id, uid: String(d.data().to), createdAt: Number(d.data().createdAt) || 0 }));
  const cards = await cardSources(db, [...friendDocs.map((f) => f.uid), ...inc.map((r) => r.uid), ...out.map((r) => r.uid)]);
  const card = (u: string): PublicFriendCard => cards.get(u)?.card ?? { uid: u, alias: null, avatar: null, school: null };
  const byName = (a: PublicFriendCard, b: PublicFriendCard) => String(a.alias || '~').localeCompare(String(b.alias || '~'), 'fr');
  const friends: FriendEntry[] = friendDocs.filter((f) => cards.has(f.uid)).map((f) => ({ ...card(f.uid), since: f.since })).sort(byName);
  const incoming: FriendRequestEntry[] = inc.filter((r) => cards.has(r.uid)).map((r) => ({ ...card(r.uid), id: r.id, createdAt: r.createdAt })).sort((a, b) => b.createdAt - a.createdAt);
  const outgoing: FriendRequestEntry[] = out.filter((r) => cards.has(r.uid)).map((r) => ({ ...card(r.uid), id: r.id, createdAt: r.createdAt })).sort((a, b) => b.createdAt - a.createdAt);
  return {
    code: profile.code,
    friends,
    incoming,
    outgoing,
    settings: {
      whoCanInvite: profile.whoCanInvite,
      findableByContact: profile.findableByContact,
      contactIdentifiers: profile.contactHashes.length,
    },
  };
}

// ─── Invite policy ──────────────────────────────────────────────────────────

/** May `sender` invite `target`, given target's policy? Pure: unit-tested. */
export function canInvite(policy: InvitePolicy, senderSchoolKey: string | null, targetSchoolKey: string | null): boolean {
  if (policy === 'nobody') return false;
  if (policy === 'school') return !!senderSchoolKey && senderSchoolKey === targetSchoolKey;
  return true;
}

// ─── Send / respond / remove ────────────────────────────────────────────────

export async function sendRequest(
  db: Db, uid: string, targetRaw: unknown, viaRaw: unknown, now: number, notify: FriendNotifier = noNotify,
): Promise<{ outcome: SendOutcome }> {
  const target = cleanUid(targetRaw);
  if (target === uid) return { outcome: 'self' };
  const via: FriendVia = cleanVia(viaRaw);
  const cards = await cardSources(db, [uid, target]);
  if (!cards.has(target)) throw new FriendsError('not_found');
  const blocks = await blockState(db, uid, target);
  // I blocked them: say so (I can unblock). They blocked me: the same answer
  // as "nobody may invite me", so a block is never revealed.
  if (blocks.iBlocked) throw new FriendsError('blocked');
  if (blocks.blockedMe) throw new FriendsError('not_accepting');

  const policy = await readPolicy(db, target);
  const relation = await relationOf(db, uid, target);
  if (relation === 'friend') return { outcome: 'already_friends' };
  if (relation === 'incoming') {
    // They already asked me: sending back is accepting.
    await acceptPair(db, target, uid, now, via);
    await tell(notify, { kind: 'accepted', from: uid, to: target });
    return { outcome: 'accepted' };
  }
  // "Mon école" is authorized on the server-written school keys only.
  const mySchool = await syncOwnSchoolKey(db, uid, cards.get(uid)?.schoolKey ?? null, now);
  if (!canInvite(policy.whoCanInvite, mySchool, policy.schoolKey)) {
    throw new FriendsError('not_accepting');
  }

  const ref = db.doc(`friendRequests/${requestId(uid, target)}`);
  const [existingSnap, cooldownSnap] = await db.getAll(ref, db.doc(`friendCooldowns/${cooldownId(uid, target)}`));
  const existing = existingSnap.data();
  if (existing?.status === 'pending') return { outcome: 'sent' };
  // Silent: the sender is not told they were declined. The cooldown doc is
  // the authority (remove / block / unblock can't touch it); the declined
  // request is still honoured for requests declined before it existed.
  if (now < (Number(cooldownSnap.data()?.until) || 0)) return { outcome: 'sent' };
  if (existing?.status === 'declined' && now - (Number(existing.updatedAt) || 0) < DECLINE_COOLDOWN_MS) {
    return { outcome: 'sent' };
  }

  const [pending, mine] = await Promise.all([
    db.collection('friendRequests').where('from', '==', uid).where('status', '==', 'pending').count().get(),
    db.collection(`users/${uid}/friends`).count().get(),
  ]);
  if ((pending.data().count ?? 0) >= MAX_PENDING_OUTGOING || (mine.data().count ?? 0) >= MAX_FRIENDS) throw new FriendsError('limit');

  await ref.set({ from: uid, to: target, status: 'pending', via, createdAt: now, updatedAt: now });
  await tell(notify, { kind: 'request', from: uid, to: target });
  return { outcome: 'sent' };
}

async function acceptPair(db: Db, from: string, to: string, now: number, viaFallback: FriendVia): Promise<void> {
  const reqRef = db.doc(`friendRequests/${requestId(from, to)}`);
  const reverseRef = db.doc(`friendRequests/${requestId(to, from)}`);
  await db.runTransaction(async (tx: any) => {
    const req = await tx.get(reqRef);
    const reverse = await tx.get(reverseRef);
    if (!req.exists || req.data()?.to !== to || req.data()?.status !== 'pending') throw new FriendsError('not_found');
    const via = cleanVia(req.data()?.via ?? viaFallback);
    tx.set(db.doc(`users/${from}/friends/${to}`), { since: now, via });
    tx.set(db.doc(`users/${to}/friends/${from}`), { since: now, via });
    tx.set(reqRef, { status: 'accepted', updatedAt: now }, { merge: true });
    if (reverse.exists) tx.delete(reverseRef);
  });
}

/** Accept or decline a request addressed to `uid`. */
export async function respond(
  db: Db, uid: string, idRaw: unknown, accept: boolean, now: number, notify: FriendNotifier = noNotify,
): Promise<{ ok: true }> {
  const id = cleanUid(idRaw);
  const snap = await db.doc(`friendRequests/${id}`).get();
  const data = snap.data();
  // Only the addressee may answer; anyone else gets the same "not found".
  if (!data || data.to !== uid || data.status !== 'pending') throw new FriendsError('not_found');
  if (accept) {
    const mine = await db.collection(`users/${uid}/friends`).count().get();
    if ((mine.data().count ?? 0) >= MAX_FRIENDS) throw new FriendsError('limit');
    if (await isBlockedEitherWay(db, uid, String(data.from))) throw new FriendsError('not_found');
    await acceptPair(db, String(data.from), uid, now, 'code');
    await tell(notify, { kind: 'accepted', from: uid, to: String(data.from) });
  } else {
    const batch = db.batch();
    batch.set(db.doc(`friendRequests/${id}`), { status: 'declined', updatedAt: now }, { merge: true });
    batch.set(db.doc(`friendCooldowns/${cooldownId(String(data.from), uid)}`), { from: String(data.from), to: uid, until: now + DECLINE_COOLDOWN_MS });
    await batch.commit();
  }
  return { ok: true };
}

/** Withdraw a request `uid` sent. */
export async function cancel(db: Db, uid: string, idRaw: unknown): Promise<{ ok: true }> {
  const id = cleanUid(idRaw);
  const ref = db.doc(`friendRequests/${id}`);
  const data = (await ref.get()).data();
  if (!data || data.from !== uid || data.status !== 'pending') throw new FriendsError('not_found');
  await ref.delete();
  return { ok: true };
}

/**
 * End a friendship on both sides (either friend may). Transactional, and
 * not_found unless they are friends, so it can't be used as a general
 * "wipe the requests between us" tool. A declined request is never deleted
 * here (and the cooldown lives in friendCooldowns anyway).
 */
export async function removeFriend(db: Db, uid: string, otherRaw: unknown): Promise<{ ok: true }> {
  const other = cleanUid(otherRaw);
  if (other === uid) throw new FriendsError('invalid_input');
  const mineRef = db.doc(`users/${uid}/friends/${other}`);
  const theirsRef = db.doc(`users/${other}/friends/${uid}`);
  const outRef = db.doc(`friendRequests/${requestId(uid, other)}`);
  const incRef = db.doc(`friendRequests/${requestId(other, uid)}`);
  await db.runTransaction(async (tx: any) => {
    const [mine, theirs, out, inc] = [await tx.get(mineRef), await tx.get(theirsRef), await tx.get(outRef), await tx.get(incRef)];
    if (!mine.exists && !theirs.exists) throw new FriendsError('not_found');
    tx.delete(mineRef);
    tx.delete(theirsRef);
    if (out.exists && out.data()?.status !== 'declined') tx.delete(outRef);
    if (inc.exists && inc.data()?.status !== 'declined') tx.delete(incRef);
  });
  return { ok: true };
}

// ─── Find by code ───────────────────────────────────────────────────────────

export async function findByCode(db: Db, uid: string, codeRaw: unknown, now: number = Date.now()): Promise<{ match: (PublicFriendCard & { relation: Relation; canInvite: boolean; blockedByMe?: true }) | null; self?: boolean }> {
  const code = normalizeFriendCode(codeRaw);
  if (!code) throw new FriendsError('invalid_input');
  const owner = (await db.doc(`friendCodes/${code}`).get()).data()?.uid;
  if (typeof owner !== 'string' || !SAFE_ID.test(owner)) return { match: null };
  if (owner === uid) return { match: null, self: true };
  const cards = await cardSources(db, [uid, owner]);
  const src = cards.get(owner);
  if (!src) return { match: null };
  const [policy, relation, blocks] = await Promise.all([readPolicy(db, owner), relationOf(db, uid, owner), blockState(db, uid, owner)]);
  // They blocked me: the code finds nobody, exactly like a wrong code.
  if (blocks.blockedMe) return { match: null };
  if (blocks.iBlocked) return { match: { ...src.card, relation: 'none', canInvite: false, blockedByMe: true } };
  return {
    match: {
      ...src.card,
      relation,
      canInvite: relation !== 'none' || canInvite(policy.whoCanInvite, await syncOwnSchoolKey(db, uid, cards.get(uid)?.schoolKey ?? null, now), policy.schoolKey),
    },
  };
}

// ─── Suggestions ────────────────────────────────────────────────────────────

export interface SuggestionCandidate {
  uid: string;
  played: boolean;
  sameSchoolSource: boolean;
}

export interface CandidateFacts {
  exists: boolean;
  onBoard: boolean;
  schoolKey: string | null;
  grade: string | null;
  whoCanInvite: InvitePolicy;
  /** The server-written school "Mon école" is authorized on (friendProfiles.schoolKey); missing → no shared school. */
  inviteSchoolKey?: string | null;
}

/**
 * The privacy filter + ranking, pure (unit-tested):
 *  - never yourself, a friend, or anyone with a request either way;
 *  - 'nobody' → never suggested; 'school' → only to their schoolmates;
 *  - a school suggestion needs the candidate ON the public board (not hidden):
 *    the board already shows alias + school, so suggesting them reveals nothing new;
 *  - same class ranks first, but the label is only ever "Ton école" —
 *    a suggestion never reveals a minor's class.
 */
export function rankSuggestions(
  me: { uid: string; schoolKey: string | null; grade: string | null; inviteSchoolKey?: string | null },
  candidates: SuggestionCandidate[],
  facts: Map<string, CandidateFacts>,
  excluded: Set<string>,
  max = MAX_SUGGESTIONS,
): Array<{ uid: string; reason: SuggestionReason }> {
  const seen = new Set<string>();
  const scored: Array<{ uid: string; reason: SuggestionReason; score: number }> = [];
  for (const c of candidates) {
    if (c.uid === me.uid || excluded.has(c.uid) || seen.has(c.uid)) continue;
    const f = facts.get(c.uid);
    if (!f || !f.exists) continue;
    const sameSchool = !!me.schoolKey && f.schoolKey === me.schoolKey;
    if (!canInvite(f.whoCanInvite, me.inviteSchoolKey ?? null, f.inviteSchoolKey ?? null)) continue;
    const bySchool = c.sameSchoolSource && sameSchool && f.onBoard;
    if (!c.played && !bySchool) continue;
    seen.add(c.uid);
    const sameClass = bySchool && !!me.grade && f.grade === me.grade;
    const score = (c.played ? 4 : 0) + (sameClass ? 2 : 0) + (bySchool ? 1 : 0);
    scored.push({ uid: c.uid, reason: c.played ? 'played' : 'school', score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, max).map(({ uid, reason }) => ({ uid, reason }));
}

export async function suggestions(db: Db, uid: string, now: number = Date.now()): Promise<{ suggestions: FriendSuggestion[] }> {
  const meSrc = (await cardSources(db, [uid])).get(uid);
  const mySchoolRaw = meSrc?.schoolRaw ?? null;
  const myInviteSchool = await syncOwnSchoolKey(db, uid, meSrc?.schoolKey ?? null, now);

  const [friendsSnap, outSnap, inSnap, challenged, challengedMe, schoolSnap, blocked] = await Promise.all([
    db.collection(`users/${uid}/friends`).limit(MAX_FRIENDS).get(),
    db.collection('friendRequests').where('from', '==', uid).limit(200).get(),
    db.collection('friendRequests').where('to', '==', uid).where('status', '==', 'pending').limit(100).get(),
    db.collection('challenges').where('challengerUid', '==', uid).limit(50).get(),
    db.collection('challenges').where('opponent.uid', '==', uid).limit(50).get(),
    mySchoolRaw
      ? db.collection('leaderboards/all-time/entries').where('school', '==', mySchoolRaw).limit(60).get()
      : Promise.resolve({ docs: [] as any[] }),
    blockedEitherWay(db, uid),
  ]);
  const excluded = new Set<string>([
    ...blocked,
    ...friendsSnap.docs.map((d: any) => d.id),
    ...outSnap.docs.map((d: any) => String(d.data().to)),
    ...inSnap.docs.map((d: any) => String(d.data().from)),
  ]);
  const candidates: SuggestionCandidate[] = [];
  for (const d of challenged.docs) {
    const opp = d.data()?.opponent?.uid;
    if (typeof opp === 'string') candidates.push({ uid: opp, played: true, sameSchoolSource: false });
  }
  for (const d of challengedMe.docs) {
    const ch = d.data()?.challengerUid;
    if (typeof ch === 'string') candidates.push({ uid: ch, played: true, sameSchoolSource: false });
  }
  for (const d of schoolSnap.docs) {
    if (d.data()?.hidden === true) continue;
    candidates.push({ uid: d.id, played: false, sameSchoolSource: true });
  }
  // Merge duplicates: someone you played AND who is at your school.
  const merged = new Map<string, SuggestionCandidate>();
  for (const c of candidates) {
    if (!SAFE_ID.test(c.uid)) continue;
    const prev = merged.get(c.uid);
    merged.set(c.uid, prev ? { uid: c.uid, played: prev.played || c.played, sameSchoolSource: prev.sameSchoolSource || c.sameSchoolSource } : c);
  }
  const ids = [...merged.keys()].filter((u) => u !== uid && !excluded.has(u)).slice(0, 80);
  if (!ids.length) return { suggestions: [] };

  const [cards, policies] = await Promise.all([
    cardSources(db, ids),
    db.getAll(...ids.map((u) => db.doc(`friendProfiles/${u}`))),
  ]);
  const facts = new Map<string, CandidateFacts>();
  ids.forEach((u, i) => {
    const c = cards.get(u);
    facts.set(u, {
      exists: !!c,
      onBoard: !!c?.onBoard,
      schoolKey: c?.schoolKey ?? null,
      grade: c?.grade ?? null,
      whoCanInvite: policies[i].exists ? cleanInvitePolicy(policies[i].data()?.whoCanInvite) : DEFAULT_INVITE_POLICY,
      inviteSchoolKey: trustedKeyOf(policies[i].data()),
    });
  });
  const ranked = rankSuggestions(
    { uid, schoolKey: meSrc?.schoolKey ?? null, grade: meSrc?.grade ?? null, inviteSchoolKey: myInviteSchool },
    [...merged.values()],
    facts,
    excluded,
  );
  return { suggestions: ranked.map((r) => ({ ...cards.get(r.uid)!.card, reason: r.reason })) };
}

// ─── Contacts ───────────────────────────────────────────────────────────────

/**
 * Match hashed address-book identifiers. The uploaded hashes are used for this
 * lookup only and never written anywhere (not logged either). They are NOT
 * anonymous: addresses and numbers are guessable, so treat them as personal
 * data; the protections are opt-in, the batch cap and the daily rate limit.
 * A match needs
 * the index entry AND the owner's live opt-in carrying that same hash, so a
 * stale index row can never out someone who opted out.
 */
export async function matchContacts(db: Db, uid: string, hashesRaw: unknown, now: number = Date.now()): Promise<{ matches: Array<PublicFriendCard & { relation: Relation }> }> {
  if (!Array.isArray(hashesRaw)) throw new FriendsError('invalid_input');
  const hashes = [...new Set(hashesRaw.filter(isContactHash))].slice(0, MAX_HASHES_PER_CALL);
  if (!hashes.length) return { matches: [] };
  const snaps = await db.getAll(...hashes.map((h) => db.doc(`contactIndex/${h}`)));
  const hashByUid = new Map<string, string>();
  snaps.forEach((s: any, i: number) => {
    const owner = s.data()?.uid;
    if (typeof owner === 'string' && owner !== uid && SAFE_ID.test(owner)) hashByUid.set(owner, hashes[i]);
  });
  const blocked = await blockedEitherWay(db, uid);
  const owners = [...hashByUid.keys()].filter((o) => !blocked.has(o));
  if (!owners.length) return { matches: [] };
  const [policies, cards] = await Promise.all([
    Promise.all(owners.map((o) => readPolicy(db, o))),
    cardSources(db, [uid, ...owners]),
  ]);
  const mySchool = await syncOwnSchoolKey(db, uid, cards.get(uid)?.schoolKey ?? null, now);
  const matches: Array<PublicFriendCard & { relation: Relation }> = [];
  for (let i = 0; i < owners.length; i++) {
    const o = owners[i], p = policies[i], c = cards.get(o);
    if (!c || !p.findableByContact || !p.contactHashes.includes(hashByUid.get(o)!)) continue;
    if (!canInvite(p.whoCanInvite, mySchool, p.schoolKey)) continue;
    matches.push({ ...c.card, relation: await relationOf(db, uid, o) });
  }
  return { matches };
}

export interface AuthIdentity {
  email?: string | null;
  emailVerified?: boolean;
  phoneNumber?: string | null;
}

/** The hashes a student can be found by: VERIFIED email / phone on their auth account only. */
export function ownContactHashes(identity: AuthIdentity): string[] {
  const out = new Set<string>();
  const email = identity.emailVerified ? normalizeEmail(identity.email) : null;
  if (email) out.add(sha256Hex(contactHashInput(email)));
  // Firebase sets phoneNumber only after an OTP: it is verified by construction.
  const phone = normalizePhone(identity.phoneNumber);
  if (phone) out.add(sha256Hex(contactHashInput(phone)));
  return [...out];
}

export async function updateSettings(
  db: Db, uid: string, body: Record<string, unknown>, now: number, loadIdentity: () => Promise<AuthIdentity>,
): Promise<FriendsOverview['settings']> {
  const profile = await ensureProfile(db, uid, now);
  // Choosing "Mon école" needs your own trusted key in place to ever match.
  await refreshOwnSchoolKey(db, uid, now);
  const next = { whoCanInvite: profile.whoCanInvite, findableByContact: profile.findableByContact, contactHashes: profile.contactHashes };
  if (body.whoCanInvite !== undefined) {
    if (typeof body.whoCanInvite !== 'string' || cleanInvitePolicy(body.whoCanInvite) !== body.whoCanInvite) throw new FriendsError('invalid_input');
    next.whoCanInvite = body.whoCanInvite as InvitePolicy;
  }
  if (body.findableByContact !== undefined) {
    if (typeof body.findableByContact !== 'boolean') throw new FriendsError('invalid_input');
    next.findableByContact = body.findableByContact;
    next.contactHashes = body.findableByContact ? ownContactHashes(await loadIdentity()) : [];
  }
  const batch = db.batch();
  for (const h of profile.contactHashes) if (!next.contactHashes.includes(h)) batch.delete(db.doc(`contactIndex/${h}`));
  for (const h of next.contactHashes) batch.set(db.doc(`contactIndex/${h}`), { uid, updatedAt: now });
  batch.set(db.doc(`friendProfiles/${uid}`), { ...next, updatedAt: now }, { merge: true });
  await batch.commit();
  return { whoCanInvite: next.whoCanInvite, findableByContact: next.findableByContact, contactIdentifiers: next.contactHashes.length };
}

// ─── Account deletion ───────────────────────────────────────────────────────

/** Remove every trace: both sides of each friendship, requests, cooldowns, blocks, push log, code, contact index. */
export async function eraseFriendsAccount(db: Db, uid: string): Promise<void> {
  const [friendsSnap, outSnap, inSnap, profileSnap, blocksMine, blocksTheirs] = await Promise.all([
    db.collection(`users/${uid}/friends`).get(),
    db.collection('friendRequests').where('from', '==', uid).get(),
    db.collection('friendRequests').where('to', '==', uid).get(),
    db.doc(`friendProfiles/${uid}`).get(),
    db.collection('friendBlocks').where('blocker', '==', uid).get(),
    db.collection('friendBlocks').where('blocked', '==', uid).get(),
  ]);
  const [pushFrom, pushTo, coolFrom, coolTo] = await Promise.all([
    db.collection('friendPushLog').where('from', '==', uid).get(),
    db.collection('friendPushLog').where('to', '==', uid).get(),
    db.collection('friendCooldowns').where('from', '==', uid).get(),
    db.collection('friendCooldowns').where('to', '==', uid).get(),
  ]);
  const refs: any[] = [];
  for (const d of [...blocksMine.docs, ...blocksTheirs.docs, ...pushFrom.docs, ...pushTo.docs, ...coolFrom.docs, ...coolTo.docs]) refs.push(d.ref);
  for (const d of friendsSnap.docs) { refs.push(d.ref, db.doc(`users/${d.id}/friends/${uid}`)); }
  for (const d of [...outSnap.docs, ...inSnap.docs]) refs.push(d.ref);
  const profile = profileFrom(profileSnap.data());
  if (profile) {
    refs.push(db.doc(`friendCodes/${profile.code}`));
    for (const h of profile.contactHashes) refs.push(db.doc(`contactIndex/${h}`));
  }
  refs.push(db.doc(`friendProfiles/${uid}`));
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}
