/**
 * contactsImport — "Trouver mes amis" from the phone's contacts, privacy-first.
 * ---------------------------------------------------------------------------
 * Only EMAIL fields are requested. Accounts have no phone number (no phone
 * sign-in, no phone on any profile), so reading or uploading numbers could
 * never match anything. shared/friends.ts and the server already understand
 * verified numbers: request Fields.PhoneNumbers here the day accounts have one.
 *
 * Each address is lower-cased (shared/friends.ts) and SHA-256'd ON THE PHONE
 * over a domain-separated string; only those hashes go to POST /api/friends
 * {action:'contacts'}, which answers with students who opted in to be found by
 * a VERIFIED address, and stores nothing.
 *
 * HASHING IS NOT ANONYMISATION. An email address (and even more a phone
 * number) can be guessed and hashed by anyone who has the algorithm, so a hash
 * is still personal data: it is sent over HTTPS, used for one lookup, never
 * logged or written. The OS may hand this code contact names along with the
 * emails; they are dropped here and never leave the phone.
 *
 * NATIVE GUARD: the same JS is delivered over the air to binaries built before
 * expo-contacts (runtimeVersion is unchanged). We ask for the native module
 * with requireOptionalNativeModule (null, no throw) and only then require the
 * package: a require() that throws outside another module's initialisation is
 * reported by Metro as a FATAL error even inside try/catch.
 */
import { requireOptionalNativeModule } from 'expo';
import { contactHashInput, contactIdentifiers, isContactHash, MAX_HASHES_PER_CALL } from '../../../shared/friends';
import { matchContactHashes, type ContactMatch } from './friendsService';

type ContactsModule = {
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getPermissionsAsync: () => Promise<{ status: string }>;
  getContactsAsync: (opts: { fields: unknown[] }) => Promise<{ data: Array<{ phoneNumbers?: Array<{ number?: string }>; emails?: Array<{ email?: string }> }> }>;
  Fields: { PhoneNumbers: unknown; Emails: unknown };
};

let cached: ContactsModule | null | undefined;

/** The native contacts module, or null when this binary does not have it. */
export function loadContactsModule(): ContactsModule | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    if (requireOptionalNativeModule('ExpoContacts')) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-contacts');
      if (mod && typeof mod.getContactsAsync === 'function') cached = mod as ContactsModule;
    }
  } catch {
    cached = null;
  }
  return cached;
}

export function contactsImportAvailable(): boolean {
  return loadContactsModule() !== null;
}

/** Test hook: forget the cached module lookup. */
export function __resetContactsModuleForTests() {
  cached = undefined;
}

export type Digest = (input: string) => Promise<string>;

/** expo-crypto SHA-256 (lower-case hex), loaded lazily so tests can inject their own. */
export const expoSha256: Digest = async (input) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Crypto = require('expo-crypto');
  return String(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input)).toLowerCase();
};

/** Hash every identifier on every card (deduped). */
export async function hashContactCards(
  cards: Array<{ phones?: unknown[]; emails?: unknown[] }>,
  digest: Digest = expoSha256,
): Promise<string[]> {
  const ids = new Set<string>();
  for (const c of cards) for (const id of contactIdentifiers(c)) ids.add(id);
  const out: string[] = [];
  for (const id of ids) {
    const h = await digest(contactHashInput(id));
    if (isContactHash(h)) out.push(h);
  }
  return out;
}

export type ImportResult =
  | { status: 'unavailable' }
  | { status: 'denied' }
  /** Nothing could be looked up (offline, daily limit…); `code` is the API error. */
  | { status: 'error'; code: string }
  | { status: 'ok'; matches: ContactMatch[]; scanned: number };

/** True when the OS permission is already granted (never prompts). */
export async function hasContactsPermission(contacts: ContactsModule | null = loadContactsModule()): Promise<boolean> {
  if (!contacts) return false;
  try {
    return (await contacts.getPermissionsAsync()).status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Ask permission, read emails, hash them, match in chunks. Call it only from
 * the student's tap. A later failed chunk keeps the matches already found (the
 * server allows 8 calls of 400 hashes a day).
 */
export async function importContacts(deps: {
  contacts?: ContactsModule | null;
  digest?: Digest;
  match?: (hashes: string[]) => Promise<{ matches: ContactMatch[] }>;
} = {}): Promise<ImportResult> {
  const Contacts = deps.contacts !== undefined ? deps.contacts : loadContactsModule();
  if (!Contacts) return { status: 'unavailable' };
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') return { status: 'denied' };
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Emails] });
  const cards = (data || []).map((c) => ({ emails: (c.emails || []).map((e) => e.email) }));
  const hashes = await hashContactCards(cards, deps.digest ?? expoSha256);
  const match = deps.match ?? matchContactHashes;
  const found = new Map<string, ContactMatch>();
  for (let i = 0; i < hashes.length; i += MAX_HASHES_PER_CALL) {
    try {
      const { matches } = await match(hashes.slice(i, i + MAX_HASHES_PER_CALL));
      for (const m of matches) found.set(m.uid, m);
    } catch (err) {
      if (i === 0) return { status: 'error', code: (err as { code?: string })?.code ?? 'unknown' };
      break;
    }
  }
  return { status: 'ok', matches: [...found.values()], scanned: cards.length };
}
