/**
 * Bac blanc sessions (Mon Bac phase 2, SPEC-BACBLANC §7): kept on the phone
 * first, then on the account.
 *
 *   phone    AsyncStorage edlight:bacblanc:<uid|guest>  (newest 6 sessions)
 *   account  users/{uid}/mastery/bacBlanc  { sessions: [...], updatedAt }
 *            (the existing owner-only `mastery/{docId}` rule covers it; no
 *            rules deploy)
 *
 * Every change is written to the phone at once (the sitting's start and its
 * deadline exist before the first question shows), then joined with the
 * account copy in a transaction (utils/bacBlanc mergeSessions: per paper the
 * newest `updatedAtMs` wins), so two devices never lose a hand-in. Offline:
 * the phone copy is the truth until the next load joins them.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  mergeSessions, newSession, startPaper, updatePaper, refreshSnapshot, closeSession, sessionStatus,
  focusChapters, FOCUS_MAX,
  type BacBlancSession, type Composition, type PaperSnapshot,
} from '../utils/bacBlanc';
import { bacBlancFocusKey, type BacBlancFocusRecord } from '../utils/dailyPractice';

export const bacBlancKey = (uid: string | null | undefined) => `edlight:bacblanc:${uid || 'guest'}`;

type Listener = (uid: string | null, sessions: BacBlancSession[]) => void;
const listeners = new Set<Listener>();
/** Called with the new list after every change (the hook re-renders; ExamTake hand-ins reach the hub). */
export function subscribeBacBlanc(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const emit = (uid: string | null, sessions: BacBlancSession[]) => { for (const fn of listeners) { try { fn(uid, sessions); } catch { /* a listener's own problem */ } } };

const clean = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function parse(raw: string | null | undefined): BacBlancSession[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    const list = Array.isArray(v) ? v : Array.isArray(v?.sessions) ? v.sessions : [];
    return list.filter((s: any) => s && typeof s.id === 'string' && Array.isArray(s.papers));
  } catch {
    return [];
  }
}

export async function readLocalSessions(uid: string | null | undefined): Promise<BacBlancSession[]> {
  return parse(await AsyncStorage.getItem(bacBlancKey(uid)).catch(() => null));
}

async function writeLocal(uid: string | null | undefined, sessions: BacBlancSession[]): Promise<void> {
  await AsyncStorage.setItem(bacBlancKey(uid), JSON.stringify({ sessions })).catch(() => {});
}

// ── Account copy ─────────────────────────────────────────────────────────────

// Firebase loads on first use, as in services/skillStore.
async function fb() {
  const [fs, { db, auth }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  return { ...fs, db, auth, ref: (uid: string) => fs.doc(db, 'users', uid, 'mastery', 'bacBlanc') };
}

export async function fetchRemoteSessions(uid: string): Promise<BacBlancSession[] | null> {
  try {
    const { getDoc, ref, auth } = await fb();
    if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
    const snap = await getDoc(ref(uid));
    return snap.exists() ? parse(JSON.stringify({ sessions: snap.data()?.sessions ?? [] })) : [];
  } catch {
    return null;
  }
}

/** Join `local` with the account copy in one transaction; returns the join (or `local` when unreachable). */
async function pushJoined(uid: string, local: BacBlancSession[]): Promise<BacBlancSession[]> {
  try {
    const { runTransaction, serverTimestamp, db, ref: refOf, auth } = await fb();
    if (!auth.currentUser || auth.currentUser.uid !== uid) return local;
    const ref = refOf(uid);
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const remote = snap.exists() ? parse(JSON.stringify({ sessions: snap.data()?.sessions ?? [] })) : [];
      const merged = mergeSessions(local, remote);
      if (JSON.stringify(merged) !== JSON.stringify(remote)) tx.set(ref, { sessions: clean(merged), updatedAt: serverTimestamp() });
      return merged;
    });
  } catch {
    return local;
  }
}

// ── Serialised changes ───────────────────────────────────────────────────────

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

/** Phone + account, joined; both copies brought up to date. */
export function loadSessions(uid: string | null | undefined): Promise<BacBlancSession[]> {
  return serial(async () => {
    const local = await readLocalSessions(uid);
    if (!uid) return local;
    const remote = await fetchRemoteSessions(uid);
    if (remote == null) return local;
    const merged = mergeSessions(local, remote);
    if (JSON.stringify(merged) !== JSON.stringify(local)) { await writeLocal(uid, merged); emit(uid, merged); }
    if (JSON.stringify(merged) !== JSON.stringify(remote)) void pushJoined(uid, merged);
    return merged;
  });
}

/**
 * One change: applied to the phone copy and saved there first (awaited), then
 * pushed to the account in the background. Returns the new list.
 */
export function mutateSessions(uid: string | null | undefined, fn: (sessions: BacBlancSession[]) => BacBlancSession[]): Promise<BacBlancSession[]> {
  return serial(async () => {
    const before = await readLocalSessions(uid);
    const after = mergeSessions(fn(before), []);
    await writeLocal(uid, after);
    emit(uid ?? null, after);
    if (uid) {
      void pushJoined(uid, after).then(async (joined) => {
        if (JSON.stringify(joined) === JSON.stringify(after)) return;
        await serial(async () => {
          const now = await readLocalSessions(uid);
          const merged = mergeSessions(now, joined);
          await writeLocal(uid, merged);
          emit(uid, merged);
        });
      });
    }
    return after;
  });
}

const mapSession = (sessions: BacBlancSession[], id: string, fn: (s: BacBlancSession) => BacBlancSession) =>
  sessions.map((s) => (s.id === id ? fn(s) : s));

/** A new session id: time + a little randomness (two devices never collide). */
export const newSessionId = (now: number = Date.now()) => `bb-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Open a Bac blanc (the 7-day window starts now). One open session at a time: an open one is returned instead. */
export async function openSession(uid: string | null | undefined, input: { track: string; composition: Composition; now?: number }): Promise<BacBlancSession | null> {
  const now = input.now ?? Date.now();
  let created: BacBlancSession | null = null;
  const after = await mutateSessions(uid, (list) => {
    const open = list.find((s) => sessionStatus(s, now) === 'open');
    if (open) { created = open; return list; }
    if (!input.composition.papers.length) return list;
    created = newSession({ id: newSessionId(now), track: input.track, composition: input.composition, now });
    return [created, ...list];
  });
  return created ? after.find((s) => s.id === (created as BacBlancSession).id) ?? null : null;
}

/** The sitting starts: startedAtMs + deadlineMs (fixed once; a second call keeps the first). */
export async function startSitting(uid: string | null | undefined, sessionId: string, subject: string, now: number = Date.now()): Promise<BacBlancSession | null> {
  const after = await mutateSessions(uid, (list) => mapSession(list, sessionId, (s) => updatePaper(s, subject, (p) => startPaper(p, now), now)));
  return after.find((s) => s.id === sessionId) ?? null;
}

/** "Abandonner l'épreuve": not counted, no note. */
export async function abandonSitting(uid: string | null | undefined, sessionId: string, subject: string, now: number = Date.now()): Promise<void> {
  await mutateSessions(uid, (list) => mapSession(list, sessionId, (s) => updatePaper(s, subject, (p) => (
    p.handedInAtMs != null || p.abandonedAtMs != null ? p : { ...p, abandonedAtMs: now }
  ), now)));
}

/** The paper was handed in (by the student or the clock): its marks are kept on the session. */
export async function recordHandIn(uid: string | null | undefined, input: {
  sessionId: string; subject: string; snapshot: PaperSnapshot; auto?: boolean; now?: number;
}): Promise<void> {
  const now = input.now ?? Date.now();
  await mutateSessions(uid, (list) => mapSession(list, input.sessionId, (s) => updatePaper(s, input.subject, (p) => (
    p.handedInAtMs != null || p.abandonedAtMs != null ? p : {
      ...p,
      startedAtMs: p.startedAtMs ?? now,
      handedInAtMs: now,
      ...(input.auto ? { autoHandIn: true } : {}),
      snapshot: input.snapshot,
    }
  ), now)));
}

/**
 * AI grades that landed since hand-in: for each handed-in paper still holding
 * `ungraded` items, re-read its result doc and copy the marks when it is the
 * same attempt (utils/bacBlanc refreshSnapshot). Returns true if anything changed.
 */
export async function refreshPendingGrades(uid: string, sessionId: string, readResult: (examId: string) => Promise<any>): Promise<boolean> {
  const list = await readLocalSessions(uid);
  const session = list.find((s) => s.id === sessionId);
  if (!session) return false;
  const waiting = session.papers.filter((p) => p.snapshot && p.snapshot.items.some((x) => x.status === 'ungraded'));
  if (!waiting.length) return false;
  const fresh = new Map<string, PaperSnapshot>();
  for (const p of waiting) {
    const doc = await readResult(p.examId).catch(() => null);
    const next = refreshSnapshot(p.snapshot as PaperSnapshot, doc);
    if (next !== p.snapshot) fresh.set(p.subject, next);
  }
  if (!fresh.size) return false;
  const now = Date.now();
  await mutateSessions(uid, (all) => mapSession(all, sessionId, (s) => {
    let out = s;
    for (const [subject, snap] of fresh) out = updatePaper(out, subject, (p) => ({ ...p, snapshot: snap }), now);
    return out;
  }));
  return true;
}

/**
 * A session that just ended: stamp it closed with its moyenne, and write its
 * 3 costliest chapters to the daily's focus (14 days, utils/dailyPractice).
 */
export async function closeIfEnded(uid: string | null | undefined, sessionId: string, opts: {
  now?: number; titleOf: (chapterId: string) => string | null | undefined;
}): Promise<boolean> {
  const now = opts.now ?? Date.now();
  let closed: BacBlancSession | null = null;
  await mutateSessions(uid, (list) => mapSession(list, sessionId, (s) => {
    if (s.closedAtMs != null && s.focusWritten) return s;
    if (sessionStatus(s, now) !== 'closed') return s;
    const c = { ...closeSession(s, now), focusWritten: true, updatedAtMs: now };
    closed = c;
    return c;
  }));
  if (!closed) return false;
  const sat = (closed as BacBlancSession).papers.filter((p) => p.handedInAtMs != null && p.abandonedAtMs == null);
  const focus = focusChapters(sat, opts.titleOf, FOCUS_MAX);
  if (focus.length) {
    const rec: BacBlancFocusRecord = { savedAtMs: now, chapters: focus.map((f) => ({ subject: f.subject, chapterId: f.chapterId })) };
    await AsyncStorage.setItem(bacBlancFocusKey(uid), JSON.stringify(rec)).catch(() => {});
  }
  return true;
}

/** The phone's copy of one session (ExamTake reads its paper's deadline from it). */
export async function readSession(uid: string | null | undefined, sessionId: string): Promise<BacBlancSession | null> {
  return (await readLocalSessions(uid)).find((s) => s.id === sessionId) ?? null;
}

/** One result doc (users/{uid}/examResults/{examId}), for the regrade refresh; null when unreadable. */
export async function readExamResult(uid: string, examId: string): Promise<any | null> {
  try {
    const { getDoc, doc, db, auth } = await fb();
    if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
    const snap = await getDoc(doc(db, 'users', uid, 'examResults', examId));
    return snap.exists() ? snap.data() : null;
  } catch {
    return null;
  }
}
