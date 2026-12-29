/**
 * Leaderboard Service
 * ───────────────────
 * Lightweight, weekly XP leaderboard. Each ISO week has its own entries
 * subcollection so the board "resets" every Monday simply by writing to a new
 * week id — no scheduled cleanup required.
 *
 * Firestore path: leaderboards/{weekId}/entries/{uid}
 *   { uid, displayName, level, xp, school, city, department, weekId, updatedAt }
 *
 * Privacy: entries are written ONLY for learners who opt in (see triviaService
 * `setLeaderboardOptIn`). Display names default to a first-name + initial alias,
 * never the full account name, because many users are minors.
 *
 * XP writes are now server-authoritative: XP-award functions POST to
 * `https://academy.edlight.org/api/leaderboard/award` (see api/leaderboard/award.ts)
 * with the caller's Firebase ID token, and the Admin SDK increments the weekly +
 * all-time entries (and claims per-game records) from a trusted uid. The client
 * can no longer write an arbitrary `xp` value straight into Firestore. READS
 * below still hit Firestore directly; only the profile-seed write
 * (updateEntryProfile) remains a bounded client write because the award
 * endpoint requires an xpDelta > 0.
 */

import { db } from './firebase';
import { awardXpDurably } from './writeOutbox';
import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp,
  increment,
  query,
  orderBy,
  limit as fbLimit,
} from 'firebase/firestore';
import type { GroupField, GroupRanking } from '../../../shared/leaderboardAgg';

/** Same serverless base as sandraService / studyPlan — the deployed web API. */
const COLLECTIVES_URL = 'https://academy.edlight.org/api/leaderboard/collectives';

/**
 * A public alias must contain at least one letter. Entries that fail this
 * (legacy ".", empty, digits-only) are never rendered on the board — the owner
 * is prompted to pick a pseudo instead of us inventing one for them.
 */
export function isValidAlias(name: any) {
  return /\p{L}/u.test(String(name || ''));
}

// ─── Week id ────────────────────────────────────────────────────────────────

/**
 * ISO-8601 week id, e.g. "2026-W26". Weeks start Monday; the week containing the
 * year's first Thursday is week 1 (matches `date.getISOWeek` semantics).
 */
export function weekId(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // nearest Thursday
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Id of the ISO week immediately before `date`'s week (same-day minus 7). */
export function prevWeekId(date = new Date()) {
  return weekId(new Date(date.getTime() - 7 * 86_400_000));
}

/** Human week number from a week id — "2026-W33" → 33 (NaN for "all-time"). */
export function weekNumber(id: string): number {
  return Number(id.split('-W')[1]);
}

/**
 * Time remaining in the current leaderboard week, i.e. until next Monday
 * 00:00 LOCAL time (the week flips when the device's date enters a new ISO
 * week — weekId() reads local date fields). Returned pre-split for display.
 */
export function timeToWeekEnd(now = new Date()): { days: number; hours: number } {
  const daysUntilMonday = (8 - now.getDay()) % 7 || 7; // Sun=0 … Sat=6 → 1..7
  const nextMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMonday);
  const ms = Math.max(0, nextMonday.getTime() - now.getTime());
  const totalHours = Math.floor(ms / 3_600_000);
  return { days: Math.floor(totalHours / 24), hours: totalHours % 24 };
}

function entriesRef(id: string) {
  return collection(db, 'leaderboards', id, 'entries');
}

function entryRef(id: string, uid: string) {
  return doc(db, 'leaderboards', id, 'entries', uid);
}

// ─── Writes ─────────────────────────────────────────────────────────────────

/**
 * POST to the server-authoritative award endpoint, through the persisted
 * outbox (services/writeOutbox): the award carries a client operation id, is
 * kept across app kills until the server confirms it, and is replayed at
 * launch / reconnect. The server dedupes by that id, so a retry never awards
 * twice (P0 validation D-3). Never throws — an XP award must not crash
 * gameplay.
 */
async function postAward(uid: string, payload: Record<string, unknown>) {
  await awardXpDurably(uid, payload);
}

/**
 * Award XP for the current event. Routes to POST /api/leaderboard/award, which
 * increments BOTH the current week's entry and the all-time entry by `xp`
 * (FieldValue.increment) and, when `meta.gameId`/`meta.score` are present,
 * claims the per-game record in the same request. `xp` is the DELTA earned this
 * event (not a lifetime total) — the server accumulates it.
 *
 * @param {string} uid  — retained for signature parity; server trusts the token.
 * @param {number} xp   — XP earned in this event (must be > 0)
 * @param {Object} meta — { displayName, level, school, city, department, gameId?, score? }
 */
export async function addWeeklyXp(uid: string, xp: number, meta: any = {}) {
  if (!uid || !xp || xp <= 0) return;
  await postAward(uid, {
    xpDelta: xp,
    // Endpoint only writes displayName when it's a valid alias, so an award
    // never erases a pseudo the learner already set.
    displayName: meta.displayName ?? undefined,
    level: meta.level || 1,
    school: meta.school ?? null,
    city: meta.city ?? null,
    department: meta.department ?? null,
    // Optional per-game record claim rides along on the same award.
    ...(meta.gameId ? { gameId: meta.gameId, score: meta.score } : {}),
  });
}

/**
 * Update only the public profile fields of the current week's entry (e.g. after
 * the learner changes their alias or school) without touching XP.
 */
export async function updateEntryProfile(uid: string, meta: any = {}) {
  if (!uid) return;
  const id = weekId();
  try {
    await setDoc(
      entryRef(id, uid),
      {
        uid,
        weekId: id,
        // Seed xp so the entry is visible to the orderBy('xp') board query —
        // Firestore drops documents that lack the ordered field. increment(0)
        // creates it as 0 on opt-in and leaves any earned XP untouched.
        xp: increment(0),
        ...(meta.displayName != null ? { displayName: meta.displayName } : {}),
        ...(meta.level != null ? { level: meta.level } : {}),
        ...(meta.school !== undefined ? { school: meta.school } : {}),
        ...(meta.city !== undefined ? { city: meta.city } : {}),
        ...(meta.department !== undefined ? { department: meta.department } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    console.error('[Leaderboard] updateEntryProfile error:', err);
  }
}

/**
 * Show or hide the learner on the public board (Profile → "Classement public").
 * XP keeps accumulating either way — hiding only flags the entries so reads
 * filter them out, and the award endpoint propagates the all-time flag into
 * each new week so a hidden learner never resurfaces on Monday.
 */
export async function setBoardVisibility(uid: string, visible: boolean) {
  if (!uid) return;
  const patch = { hidden: !visible, updatedAt: serverTimestamp() };
  try {
    await Promise.all([
      setDoc(entryRef(weekId(), uid), patch, { merge: true }),
      setDoc(entryRef(ALL_TIME_ID, uid), patch, { merge: true }),
    ]);
  } catch (err) {
    console.error('[Leaderboard] setBoardVisibility error:', err);
  }
}

/**
 * Stamp a changed school on the all-time entry now, rather than at the next XP
 * award (which writes the current school onto both entries anyway). Same
 * bounded client write as `updateEntryProfile`: `increment(0)` keeps the
 * stored XP untouched and satisfies the rules' "xp never decreases" check.
 */
export async function updateAllTimeEntrySchool(uid: string, school: string | null) {
  if (!uid) return;
  try {
    await setDoc(
      entryRef(ALL_TIME_ID, uid),
      { uid, xp: increment(0), school, updatedAt: serverTimestamp() },
      { merge: true },
    );
  } catch (err) {
    console.error('[Leaderboard] updateAllTimeEntrySchool error:', err);
  }
}

// ─── All-time board ─────────────────────────────────────────────────────────
// Same entries shape under a fixed period id.

const ALL_TIME_ID = 'all-time';

/**
 * @deprecated No-op. The all-time entry is now incremented server-side by the
 * award endpoint inside addWeeklyXp (a single POST /api/leaderboard/award
 * increments BOTH the weekly and all-time entries by the earned delta). This
 * used to write an ABSOLUTE lifetime total; calling the endpoint AND writing an
 * absolute value would double-count, so this is intentionally a no-op. Kept
 * exported so the public signature is preserved for any legacy caller.
 */
export async function upsertAllTimeEntry(_uid: string, _meta: any = {}) {
  /* intentionally empty — see addWeeklyXp / api/leaderboard/award */
}

export async function getAllTimeTop(max = 50) {
  return getWeeklyTop(max, ALL_TIME_ID);
}

// ─── Per-game records ───────────────────────────────────────────────────────
// One public doc holding the best-ever score per arcade game and who set it.
// Only opted-in players (public alias) can hold a record.

function recordsRef() {
  return doc(db, 'leaderboards', 'records');
}

/** { [gameId]: { score, displayName, uid } } — {} on error. */
export async function getGameRecords() {
  try {
    const snap = await getDoc(recordsRef());
    return snap.exists() ? (snap.data() as any).games || {} : {};
  } catch (err) {
    console.error('[Leaderboard] getGameRecords error:', err);
    return {};
  }
}

/**
 * @deprecated No-op. Record claims now ride along on the award endpoint:
 * recordGameResult passes { gameId, score } to addWeeklyXp, and
 * POST /api/leaderboard/award claims the per-game record transactionally in the
 * same request (server-authoritative, from a trusted uid). Kept exported so the
 * public signature is preserved for any legacy caller.
 */
export async function maybeSetGameRecord(_uid: string, _gameId: string, _score: number, _displayName: any) {
  /* intentionally empty — see addWeeklyXp / api/leaderboard/award */
}

// ─── Reads ──────────────────────────────────────────────────────────────────

/**
 * Top entries for a week, ranked by XP desc. Returns [] on error/offline so the
 * UI can degrade gracefully.
 */
export async function getWeeklyTop(max = 50, id = weekId()) {
  try {
    const q = query(entriesRef(id), orderBy('xp', 'desc'), fbLimit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d, i) => ({ rank: i + 1, id: d.id, ...(d.data() as any) }));
  } catch (err) {
    console.error('[Leaderboard] getWeeklyTop error:', err);
    return [];
  }
}

/**
 * Exhaustive collective ranking (schools/cities/departments) for the period,
 * computed server-side over ALL entries — see GET /api/leaderboard/collectives.
 * Returns [] on error/offline so the caller can fall back to a local aggregate.
 */
export async function getCollectives(
  field: GroupField,
  period: 'week' | 'all' = 'week',
): Promise<GroupRanking[]> {
  try {
    const res = await fetch(`${COLLECTIVES_URL}?field=${field}&period=${period}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.groups) ? (data.groups as GroupRanking[]) : [];
  } catch (err) {
    console.error('[Leaderboard] getCollectives error:', err);
    return [];
  }
}

/**
 * A CLOSED week's collectives (GET /api/leaderboard/collectives?week=<id>):
 * the same endpoint, aggregation and entry cap as the current week, so a
 * total read here has the same scope as useCollectives' totalXp. Returns null
 * unless the server answered for exactly that week (an endpoint that ignores
 * `week` answers with the current week: never used as last week's).
 */
export async function getClosedWeekCollectives(field: GroupField, week: string): Promise<GroupRanking[] | null> {
  try {
    const res = await fetch(`${COLLECTIVES_URL}?field=${field}&period=week&week=${encodeURIComponent(week)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.weekId === week && Array.isArray(data?.groups) ? (data.groups as GroupRanking[]) : null;
  } catch (err) {
    console.error('[Leaderboard] getClosedWeekCollectives error:', err);
    return null;
  }
}

/** A single learner's entry for the current week (or null). */
export async function getUserWeeklyEntry(uid: string, id = weekId()) {
  if (!uid) return null;
  try {
    const snap = await getDoc(entryRef(id, uid));
    return snap.exists() ? { id: snap.id, ...(snap.data() as any) } : null;
  } catch (err) {
    console.error('[Leaderboard] getUserWeeklyEntry error:', err);
    return null;
  }
}
