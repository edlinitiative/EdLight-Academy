/**
 * friends — what the app and the API must agree on about "Mes amis".
 * ---------------------------------------------------------------------------
 * Used by api/_lib/friends.ts (server) and mobile/src/services/friendsService.ts
 * (app). No Firestore, no crypto here: hashing is done by each side with its own
 * SHA-256 (node:crypto on the server, expo-crypto on the phone) over the exact
 * string `contactHashInput()` returns, so the two can never disagree on what is
 * hashed.
 *
 * Privacy model (most students are minors):
 *  - A student is found by an exact FRIEND CODE they chose to share, never by a
 *    searchable name. Aliases are not unique and searching names would let
 *    anyone browse minors; a code is a key the owner hands out.
 *  - Contact matching: the phone sends SHA-256 hashes of its address book's
 *    normalized numbers (E.164) and emails; the server answers with the
 *    students who OPTED IN to be found that way and whose matching identifier
 *    is VERIFIED on their account. Uploaded hashes are never stored.
 *  - A public card is alias + avatar + school. Never a full name, class,
 *    email, phone or city.
 */

/** Who may send me a friend request. */
export type InvitePolicy = 'everyone' | 'school' | 'nobody';
export const INVITE_POLICIES: readonly InvitePolicy[] = ['everyone', 'school', 'nobody'];
export const DEFAULT_INVITE_POLICY: InvitePolicy = 'everyone';

export function cleanInvitePolicy(v: unknown): InvitePolicy {
  return INVITE_POLICIES.includes(v as InvitePolicy) ? (v as InvitePolicy) : DEFAULT_INVITE_POLICY;
}

/** Why someone is suggested. Never "même classe": that would reveal a minor's class. */
export type SuggestionReason = 'school' | 'played' | 'contact';

/** How a friendship started (kept on the friend doc, for analytics only). */
export type FriendVia = 'code' | 'suggestion' | 'contact' | 'link';
export function cleanVia(v: unknown): FriendVia {
  return v === 'suggestion' || v === 'contact' || v === 'link' ? v : 'code';
}

/** Everything another student may learn about you. */
export interface PublicFriendCard {
  uid: string;
  alias: string | null;
  avatar: string | null;
  school: string | null;
}

export interface FriendEntry extends PublicFriendCard { since: number }
export interface FriendRequestEntry extends PublicFriendCard { id: string; createdAt: number }
export interface FriendSuggestion extends PublicFriendCard { reason: SuggestionReason }
/** Someone you blocked (Réglages › Confidentialité › Bloqués). */
export interface BlockedEntry extends PublicFriendCard { blockedAt: number }
/** At most this many blocks per student (a list a person can manage). */
export const MAX_BLOCKS = 500;

export interface FriendsSettings {
  whoCanInvite: InvitePolicy;
  findableByContact: boolean;
  /** How many verified identifiers (email / phone) back the contact opt-in. */
  contactIdentifiers: number;
}

export interface FriendsOverview {
  code: string;
  friends: FriendEntry[];
  incoming: FriendRequestEntry[];
  outgoing: FriendRequestEntry[];
  settings: FriendsSettings;
}

/** The result of "add" (by code, suggestion or contact). */
export type SendOutcome = 'sent' | 'already_friends' | 'accepted' | 'self';

// ─── Friend codes ───────────────────────────────────────────────────────────

/** No 0/O/1/I/L: a code is read aloud and typed from a screenshot. */
export const FRIEND_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const FRIEND_CODE_LENGTH = 6;

/** "ted 4k7q" → "TED4K7Q"-style cleanup; null when it cannot be a code. */
export function normalizeFriendCode(raw: unknown): string | null {
  const s = String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== FRIEND_CODE_LENGTH) return null;
  for (const ch of s) if (!FRIEND_CODE_ALPHABET.includes(ch)) return null;
  return s;
}

/** A code from `FRIEND_CODE_LENGTH` random bytes. */
export function friendCodeFromBytes(bytes: ArrayLike<number>): string {
  let out = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) out += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
  return out;
}

export const FRIEND_LINK_BASE = 'https://academy.edlight.org/amis/';
export function friendLink(code: string): string {
  return `${FRIEND_LINK_BASE}${code}`;
}

// ─── Contact normalization ──────────────────────────────────────────────────

/**
 * A phone number as E.164 ("+50937123456"), or null.
 *
 * The audience is Haitian: a bare 8-digit number is a Haitian mobile/landline
 * (+509). A 10-digit number starting 2–9 is North American (+1, the diaspora),
 * as is 11 digits starting with 1. "00" is the international prefix. Anything
 * else must already carry its country code.
 */
export function normalizePhone(raw: unknown, defaultCountry = '509'): string | null {
  let s = String(raw ?? '').trim();
  if (!s) return null;
  s = s.replace(/[\s().\- ]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  const plus = s.startsWith('+');
  const digits = (plus ? s.slice(1) : s);
  if (!/^\d+$/.test(digits)) return null;
  let e164: string;
  if (plus) e164 = digits;
  else if (digits.length === 8) e164 = `${defaultCountry}${digits}`;
  else if (digits.length === 11 && digits.startsWith('509')) e164 = digits;
  else if (digits.length === 10 && /^[2-9]/.test(digits)) e164 = `1${digits}`;
  else if (digits.length === 11 && digits.startsWith('1')) e164 = digits;
  else return null;
  if (e164.length < 8 || e164.length > 15 || e164.startsWith('0')) return null;
  return `+${e164}`;
}

/** Trimmed, lower-cased email, or null when it is not one. */
export function normalizeEmail(raw: unknown): string | null {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return null;
  return s;
}

/**
 * The exact string that gets SHA-256'd. The prefix keeps these hashes useless
 * outside EdLight (a plain sha256(phone) table from another service does not
 * match). It is domain separation, not secrecy, and hashing is NOT
 * anonymisation: phone numbers are a small space and emails are guessable,
 * which is why the uploaded hashes are never stored.
 */
export const CONTACT_HASH_PREFIX = 'edlight-contacts-v1:';
export function contactHashInput(normalized: string): string {
  return `${CONTACT_HASH_PREFIX}${normalized}`;
}

/** A lower-case hex SHA-256. */
export function isContactHash(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
}

/** Every normalized identifier on one address-book card (deduped). */
export function contactIdentifiers(card: { phones?: unknown[]; emails?: unknown[] }): string[] {
  const out = new Set<string>();
  for (const p of card.phones || []) { const n = normalizePhone(p); if (n) out.add(n); }
  for (const e of card.emails || []) { const n = normalizeEmail(e); if (n) out.add(n); }
  return [...out];
}

/** Server and client limits. The client chunks; the server truncates. */
export const MAX_HASHES_PER_CALL = 400;
export const DAILY_HASH_BUDGET = 3000;
export const MAX_FRIENDS = 500;
export const MAX_PENDING_OUTGOING = 50;
