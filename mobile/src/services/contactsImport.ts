/**
 * contactsImport — "Importer mes contacts", privacy-first.
 * ---------------------------------------------------------------------------
 * Names never leave the phone. Each address-book number is normalized to E.164
 * (Haiti default +509) and each email lower-cased (shared/friends.ts), then
 * SHA-256'd ON THE PHONE over a domain-separated string; only those hashes go
 * to POST /api/friends {action:'contacts'}, which answers with the students who
 * opted in to be found by a VERIFIED number/email — and stores nothing.
 *
 * NATIVE GUARD: `expo-contacts` is not in this build (it needs a native
 * module, so it cannot ship over the air). `loadContactsModule()` requires it
 * inside try/catch — Expo's Metro config treats a try-wrapped require as an
 * optional dependency, so the bundle builds without the package and the
 * require throws at runtime. When it throws, `contactsImportAvailable()` is
 * false and the UI hides the row. Adding the package + a native build turns
 * the whole path on with no code change (see the friends report).
 */
import { contactHashInput, contactIdentifiers, isContactHash, MAX_HASHES_PER_CALL } from '../../../shared/friends';
import { matchContactHashes, type ContactMatch } from './friendsService';

type ContactsModule = {
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getPermissionsAsync: () => Promise<{ status: string }>;
  getContactsAsync: (opts: { fields: unknown[] }) => Promise<{ data: Array<{ phoneNumbers?: Array<{ number?: string }>; emails?: Array<{ email?: string }> }> }>;
  Fields: { PhoneNumbers: unknown; Emails: unknown };
};

let cached: ContactsModule | null | undefined;

/** The native contacts module, or null when this build does not have it. */
export function loadContactsModule(): ContactsModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-contacts');
    cached = mod && typeof mod.getContactsAsync === 'function' ? (mod as ContactsModule) : null;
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
  | { status: 'ok'; matches: ContactMatch[]; scanned: number };

/**
 * Ask permission, read numbers + emails, hash them, match in chunks. A failed
 * chunk keeps the matches already found (the daily server budget is ~3,200).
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
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails] });
  const cards = (data || []).map((c) => ({
    phones: (c.phoneNumbers || []).map((p) => p.number),
    emails: (c.emails || []).map((e) => e.email),
  }));
  const hashes = await hashContactCards(cards, deps.digest ?? expoSha256);
  const match = deps.match ?? matchContactHashes;
  const found = new Map<string, ContactMatch>();
  for (let i = 0; i < hashes.length; i += MAX_HASHES_PER_CALL) {
    try {
      const { matches } = await match(hashes.slice(i, i + MAX_HASHES_PER_CALL));
      for (const m of matches) found.set(m.uid, m);
    } catch {
      break;
    }
  }
  return { status: 'ok', matches: [...found.values()], scanned: cards.length };
}
