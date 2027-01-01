/**
 * api/_lib/assessmentLock.ts — is this student in the middle of something
 * Sandra must not help with? Read by /api/chat before anything else.
 *
 * What the server can see:
 *   exam        users/{uid}/examAttempts/{id}.status === 'in_progress'
 *               (written by web and every app version)
 *   arena       a championship in `doors`/`live` the caller is registered in
 *   tournament  a live room in its time window, or an unfinished timed attempt
 *   duel, trivia, solo games
 *               played entirely on the device: the client says so
 *               (sandraRounds/{uid}, api/sandra-safety). Older builds and a
 *               modified client send nothing, so these cannot be stopped.
 *
 * Every lock expires by itself: an abandoned paper or round never locks a
 * student out for good.
 */

export type LockKind = 'exam' | 'competition';

type DocSnap = { exists: boolean; data(): Record<string, any> | undefined };
type QuerySnap = { docs: Array<DocSnap & { id: string }> };
type Query = {
  where(field: string, op: any, value: any): Query;
  orderBy(field: string, dir?: 'asc' | 'desc'): Query;
  limit(n: number): Query;
  get(): Promise<QuerySnap>;
};
export interface LockDb {
  doc(path: string): { get(): Promise<DocSnap> };
  collection(path: string): Query;
}

const MINUTE = 60_000;
/** A paper untouched this long no longer blocks (unless its clock has more left). */
export const EXAM_IDLE_MS = 30 * MINUTE;
/** No paper blocks longer than this after its last save. */
export const EXAM_MAX_MS = 5 * 60 * MINUTE;
const EDGE_MS = 15 * MINUTE;
const ARENA_MAX_MS = 6 * 60 * MINUTE;
export const ROUND_TTL_MS = 10 * MINUTE;
/** Practice sets built by the app show hints and "Explique-moi": not exams. */
const PRACTICE_ID = /^custom-(daily|similar|mistakes|review|diagnostic)-/;

const millis = (v: any): number =>
  typeof v?.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : NaN;

/** Until when an in-progress attempt document blocks Sandra (0 = it does not). */
export function examLockUntil(id: string, attempt: Record<string, any>): number {
  if (attempt.status !== 'in_progress' || PRACTICE_ID.test(id)) return 0;
  // The server timestamp first: phone clocks are often wrong.
  const saved = millis(attempt.updated_at) || millis(attempt.updated_at_ms);
  if (!saved) return 0;
  const left = Number(attempt.secondsLeft) > 0 ? Number(attempt.secondsLeft) * 1000 : 0;
  return saved + Math.min(EXAM_MAX_MS, Math.max(EXAM_IDLE_MS, left));
}

async function examOpen(db: LockDb, uid: string, now: number): Promise<boolean> {
  const snap = await db.collection(`users/${uid}/examAttempts`).orderBy('updated_at', 'desc').limit(20).get();
  return snap.docs.some((d) => examLockUntil(d.id, d.data() || {}) > now);
}

async function arenaOpen(db: LockDb, uid: string, now: number): Promise<boolean> {
  const arena = await db.collection('tournaments').where('state', 'in', ['doors', 'live']).limit(10).get();
  const flags = await Promise.all(arena.docs.map(async (d) => {
    const startsAt = millis(d.data()?.startsAt);
    if (startsAt && now > startsAt + ARENA_MAX_MS) return false; // a state that never advanced
    return (await db.doc(`tournaments/${d.id}/players/${uid}`).get()).exists;
  }));
  return flags.some(Boolean);
}

/** A timed attempt still being played: unfinished and touched recently. */
function attemptActive(snap: DocSnap, questionMs: number, now: number): boolean {
  if (!snap.exists) return false;
  const a = snap.data() || {};
  if (a.done) return false;
  const last = Math.max(Number(a.startedAt) || 0, ...(Array.isArray(a.servedAt) ? a.servedAt.map(Number) : []));
  return now <= last + questionMs + EDGE_MS;
}

async function tournamentOpen(db: LockDb, uid: string, tid: string, now: number): Promise<boolean> {
  const snap = await db.doc(`userTournaments/${tid}`).get();
  if (!snap.exists) return false;
  const t = snap.data() || {};
  if (t.state === 'finished' || t.state === 'cancelled') return false;
  const s = t.schedule || {};
  if (!(now >= Number(s.startsAt) - EDGE_MS && now <= Number(s.endsAt) + EDGE_MS)) return false;
  if (t.format === 'live') return true;
  // Manches, window and bracket formats stay open for days: only a round the
  // student is actually playing counts.
  const questionMs = Number(s.questionMs) || MINUTE;
  // Every round whose window holds `now`: at a handover the previous round is
  // still inside EDGE_MS while the next one has already opened.
  const rounds = (Array.isArray(s.rounds) ? s.rounds : []).filter(
    (r: any) => now >= r.opensAt && now <= r.closesAt + EDGE_MS,
  );
  if (!rounds.length) return false;
  const [claim, ...solos] = await Promise.all([
    db.doc(`userTournaments/${tid}/claims/${uid}`).get(),
    ...rounds.map((r: any) => db.doc(`userTournaments/${tid}/attempts/${r.index}_${uid}`).get()),
  ]);
  if (solos.some((solo) => attemptActive(solo, questionMs, now))) return true;
  const entryId = claim.exists ? String(claim.data()?.entryId || '') : '';
  if (!entryId) return false;
  const team = await db.doc(`userTournaments/${tid}/teamAttempts/0_${entryId}`).get();
  return attemptActive(team, questionMs, now);
}

async function tournamentsOpen(db: LockDb, uid: string, now: number): Promise<boolean> {
  const mine = await db.collection(`users/${uid}/myTournaments`)
    .where('startsAt', '<=', now + EDGE_MS)
    .orderBy('startsAt', 'desc')
    .limit(25)
    .get();
  const flags = await Promise.all(mine.docs.map((d) => tournamentOpen(db, uid, String(d.data()?.tid || d.id), now)));
  return flags.some(Boolean);
}

async function clientRoundOpen(db: LockDb, uid: string, now: number): Promise<boolean> {
  const snap = await db.doc(`sandraRounds/${uid}`).get();
  const until = snap.exists ? Number(snap.data()?.until) : 0;
  // A stored value far in the future (never written by us) is ignored.
  return until > now && until <= now + ROUND_TTL_MS;
}

/** Throws on a read failure: the caller refuses rather than answers blind. */
export async function findOpenAssessment(db: LockDb, uid: string, now = Date.now()): Promise<LockKind | null> {
  const [exam, ...rounds] = await Promise.all([
    examOpen(db, uid, now),
    arenaOpen(db, uid, now),
    tournamentsOpen(db, uid, now),
    clientRoundOpen(db, uid, now),
  ]);
  if (exam) return 'exam';
  return rounds.some(Boolean) ? 'competition' : null;
}

export const LOCK_MESSAGE: Record<LockKind, { fr: string; ht: string }> = {
  exam: {
    fr: 'Sandra est en pause : un examen est encore ouvert. Remets ta copie, ou reviens un peu plus tard. Si quelque chose ne va pas, parle à un adulte de confiance.',
    ht: 'Sandra ap tann : yon egzamen toujou louvri. Remèt kopi ou, oswa tounen yon ti kras pita. Si yon bagay pa bon, pale ak yon granmoun ou fè konfyans.',
  },
  competition: {
    fr: 'Sandra est en pause pendant une partie. Reviens après. Si quelque chose ne va pas, parle à un adulte de confiance.',
    ht: 'Sandra ap tann pandan yon pati. Tounen apre. Si yon bagay pa bon, pale ak yon granmoun ou fè konfyans.',
  },
};
