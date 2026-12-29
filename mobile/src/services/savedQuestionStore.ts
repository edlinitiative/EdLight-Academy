/**
 * "À revoir" (saved questions): persistence + sync. The model is
 * utils/savedQuestions; the React face is hooks/useSavedQuestions.
 *
 *   device   AsyncStorage `edlight-saved-questions`, one map per owner (uid or 'guest')
 *   account  users/{uid}/saved/questions  { items: SavedMap, updatedAt }
 *
 * Same discipline as services/skillStore: guest saves are carried into the
 * account at the first sign-in sync, writes are debounced and joined with the
 * server copy in a transaction (per key, the latest change wins; removals are
 * tombstones), and every network failure is swallowed.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import {
  toggleIn, removeIn, mergeSaved, sameSaved, toSavedWire, type SavedMap, type SavedQuestion,
} from '../utils/savedQuestions';

export const GUEST_OWNER = 'guest';

type SavedState = {
  byOwner: Record<string, SavedMap>;
  toggle: (owner: string, item: Omit<SavedQuestion, 'at' | 'savedAt' | 'removed'>, now?: number) => void;
  remove: (owner: string, key: string, now?: number) => void;
  /** Join an owner's map with a copy (e.g. the server's). */
  setOwnerMap: (owner: string, map: SavedMap) => void;
  /** Fold the guest map into `owner` and forget the guest copy. */
  adoptGuest: (owner: string) => void;
};

export const useSavedStore = create<SavedState>()(
  persist(
    (set) => ({
      byOwner: {},
      toggle: (owner, item, now) => set((s) => ({ byOwner: { ...s.byOwner, [owner]: toggleIn(s.byOwner[owner] ?? {}, item, now) } })),
      remove: (owner, key, now) => set((s) => {
        const cur = s.byOwner[owner] ?? {};
        const next = removeIn(cur, key, now);
        return next === cur ? s : { byOwner: { ...s.byOwner, [owner]: next } };
      }),
      setOwnerMap: (owner, map) => set((s) => ({ byOwner: { ...s.byOwner, [owner]: mergeSaved(s.byOwner[owner] ?? {}, map ?? {}) } })),
      adoptGuest: (owner) => set((s) => {
        const guest = s.byOwner[GUEST_OWNER];
        if (!guest || owner === GUEST_OWNER || !Object.keys(guest).length) return s;
        const { [GUEST_OWNER]: _g, ...rest } = s.byOwner;
        return { byOwner: { ...rest, [owner]: mergeSaved(s.byOwner[owner] ?? {}, guest) } };
      }),
    }),
    {
      name: 'edlight-saved-questions',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ byOwner: s.byOwner }),
    },
  ),
);

/** The signed-in uid, else the guest owner. */
export function currentSavedOwner(): string {
  const s = useStore.getState() as any;
  return s?.isAuthenticated && s?.user?.uid ? String(s.user.uid) : GUEST_OWNER;
}

export function savedOf(owner: string): SavedMap {
  return useSavedStore.getState().byOwner[owner] ?? {};
}

// ── Sync ─────────────────────────────────────────────────────────────────────

const PUSH_DEBOUNCE_MS = 4000;

async function fb() {
  const [fs, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  return { ...fs, db, ref: (uid: string) => fs.doc(db, 'users', uid, 'saved', 'questions') };
}

const asMap = (raw: unknown): SavedMap => (raw && typeof raw === 'object' ? (raw as SavedMap) : {});

export async function fetchRemoteSaved(uid: string): Promise<SavedMap> {
  try {
    const { getDoc, ref } = await fb();
    const snap = await getDoc(ref(uid));
    return snap.exists() ? asMap(snap.data()?.items) : {};
  } catch (error) {
    console.warn('[Saved] fetch failed:', error);
    return {};
  }
}

async function pushJoined(uid: string, local: SavedMap): Promise<SavedMap> {
  const { runTransaction, serverTimestamp, db, ref: refOf } = await fb();
  const ref = refOf(uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const remote = snap.exists() ? asMap(snap.data()?.items) : {};
    const merged = mergeSaved(local, remote);
    // Whole map replaced (not merged field by field): pruned tombstones must go.
    if (!sameSaved(remote, merged)) tx.set(ref, { items: toSavedWire(merged), updatedAt: serverTimestamp() });
    return merged;
  });
}

let lastPushed: SavedMap | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;

const signedInAs = (uid: string) => {
  const s = useStore.getState() as any;
  return !!uid && !!s?.isAuthenticated && s?.user?.uid === uid;
};

async function runPush(): Promise<void> {
  const uid = currentSavedOwner();
  if (uid === GUEST_OWNER) return;
  const local = savedOf(uid);
  lastPushed = local;
  try {
    const merged = await pushJoined(uid, local);
    if (!signedInAs(uid)) return;
    lastPushed = merged;
    if (!sameSaved(local, merged)) useSavedStore.getState().setOwnerMap(uid, merged);
  } catch (error) {
    console.warn('[Saved] push deferred:', error);
  }
}

/** Sign-in: carry guest saves over, join with the server, write back if ahead. */
export async function syncSavedOnLogin(uid: string): Promise<void> {
  if (!uid || !signedInAs(uid)) return;
  useSavedStore.getState().adoptGuest(uid);
  const remote = await fetchRemoteSaved(uid);
  if (!signedInAs(uid)) return;
  const local = savedOf(uid);
  const merged = mergeSaved(local, remote);
  if (!sameSaved(local, merged)) useSavedStore.getState().setOwnerMap(uid, merged);
  lastPushed = merged;
  if (!sameSaved(remote, merged)) await runPush();
}

/** Watch the store and mirror the signed-in student's map (debounced). */
export function startSavedSync(): () => void {
  if (unsub) return unsub;
  unsub = useSavedStore.subscribe((state, prev) => {
    const uid = currentSavedOwner();
    if (uid === GUEST_OWNER) return;
    const cur = state.byOwner[uid];
    if (!cur || cur === prev.byOwner[uid]) return;
    if (lastPushed && sameSaved(lastPushed, cur)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void runPush(); }, PUSH_DEBOUNCE_MS);
  });
  return unsub;
}

/** Sign-out: push what the debounce holds (bounded by the caller). */
export async function flushSavedSync(): Promise<void> {
  if (!timer) return;
  clearTimeout(timer); timer = null;
  await runPush();
}

/** Sign-out: drop the pending write; the subscription gates itself on auth. */
export function stopSavedSync(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  lastPushed = null;
}
