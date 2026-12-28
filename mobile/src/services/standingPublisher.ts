/**
 * The student's own "examStanding" for the Top X % aggregate (SPEC-PERCENTILE,
 * shared/percentile.ts): their Mon Bac readiness per subject, written to their
 * own user doc once per local day, read by the daily cron
 * api/cron-percentiles. Bac with a série only, signed in only, and never when
 * "Apparaître dans le classement" is off: then the field is deleted instead.
 *
 * Offline / permission errors are swallowed: the next day (or the next open)
 * tries again. Cost: one profile read + one write per student per day.
 */
import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc, deleteField } from 'firebase/firestore';
import { db } from './firebase';
import { buildStanding, BAC_TRACKS } from '../../../shared/percentile';
import { localDateKey } from '../utils/dailyPractice';

export const standingDayKey = (uid: string) => `edlight:examStanding:day:${uid}`;

export type StandingRow = { subject: string; pct: number | null; questions: number; lastAt?: number };
export type PublishResult = 'written' | 'withdrawn' | 'skipped';

const inFlight = new Set<string>();

/** The board switch, read fresh: missing = visible (everyone is on the board by default). */
async function boardVisible(uid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, 'users', uid, 'gamification', 'profile'));
  const board = snap.exists() ? (snap.data() as any)?.leaderboard : null;
  return board?.optedIn !== false;
}

export async function publishStanding(
  uid: string | null | undefined,
  { exam, track, rows, now = Date.now(), dayKey = localDateKey() }: {
    exam: string | null | undefined; track: string | null | undefined; rows: StandingRow[]; now?: number; dayKey?: string;
  },
): Promise<PublishResult> {
  if (!uid || exam !== 'bac' || !track || !(BAC_TRACKS as readonly string[]).includes(track)) return 'skipped';
  if (inFlight.has(uid)) return 'skipped';
  inFlight.add(uid);
  try {
    if ((await AsyncStorage.getItem(standingDayKey(uid))) === dayKey) return 'skipped';
    if (!(await boardVisible(uid))) {
      await setDoc(doc(db, 'users', uid), { examStanding: deleteField() }, { merge: true });
      await AsyncStorage.setItem(standingDayKey(uid), dayKey);
      return 'withdrawn';
    }
    const standing = buildStanding({ track, rows, now, dayKey });
    if (!standing) return 'skipped'; // nothing measured yet: try again when rows fill in
    // mergeFields replaces the whole map, so a subject dropped since yesterday does not linger.
    await setDoc(doc(db, 'users', uid), { examStanding: standing }, { mergeFields: ['examStanding'] });
    await AsyncStorage.setItem(standingDayKey(uid), dayKey);
    return 'written';
  } catch {
    return 'skipped';
  } finally {
    inFlight.delete(uid);
  }
}

/** Board switch turned off (Réglages): stop being counted now. The next publish re-checks the switch. */
export async function withdrawStanding(uid: string | null | undefined): Promise<void> {
  if (!uid) return;
  try {
    await setDoc(doc(db, 'users', uid), { examStanding: deleteField() }, { merge: true });
  } catch { /* offline: the daily publish withdraws it on the next open */ }
  try { await AsyncStorage.removeItem(standingDayKey(uid)); } catch { /* best-effort */ }
}

/** The Réglages board switch changed: off → withdraw now; on → publish again at the next open, not tomorrow. */
export async function onBoardVisibilityChanged(uid: string | null | undefined, visible: boolean): Promise<void> {
  if (!uid) return;
  if (!visible) return withdrawStanding(uid);
  try { await AsyncStorage.removeItem(standingDayKey(uid)); } catch { /* best-effort */ }
}

/**
 * Called from useMonBacCore: `ready` only once the catalog and the exam results
 * are in, so a half-loaded (skills-only) readiness is never published.
 */
export function usePublishStanding(uid: string | null, exam: { kind: string; own: boolean; track: string | null }, rows: StandingRow[], ready: boolean) {
  useEffect(() => {
    if (!uid || !ready || !exam.own || exam.kind !== 'bac' || !exam.track) return;
    void publishStanding(uid, { exam: exam.kind, track: exam.track, rows });
  }, [uid, ready, exam.own, exam.kind, exam.track, rows]);
}
