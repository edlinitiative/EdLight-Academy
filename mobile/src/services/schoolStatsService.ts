/**
 * Mon école's public aggregates (`schoolStats/{id}`, written nightly by
 * api/cron-school-stats.ts) and the student's "Apparaître parmi les meilleurs
 * de mon école" switch (`users/{uid}.showInSchoolTop`, default on).
 *
 * Reads are public (firestore.rules) and one document each. A missing
 * document, a denied read (rules not deployed yet) or an offline read all
 * return null: the screen then simply shows no stats sections.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { schoolStatsId, type SchoolStatsDoc } from '../../../shared/schoolStats';

export const SCHOOL_STATS_VISIBILITY_URL = 'https://academy.edlight.org/api/school-stats-visibility';

export async function getSchoolStats(school: string | null | undefined): Promise<SchoolStatsDoc | null> {
  const id = schoolStatsId(school);
  if (!id) return null;
  try {
    const snap = await getDoc(doc(db, 'schoolStats', id));
    return snap.exists() ? (snap.data() as SchoolStatsDoc) : null;
  } catch {
    return null;
  }
}

/** The switch, from the user's own document. Absent = on (the leaderboard's opt-out model). */
export async function getShowInSchoolTop(uid: string | null | undefined): Promise<boolean> {
  if (!uid) return true;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? snap.data()?.showInSchoolTop !== false : true;
  } catch {
    return true;
  }
}

/**
 * Save the switch. The user-doc write comes first (works offline, and is the
 * field the nightly cron reads); the API call then removes the student's row
 * from the school's current document at once when they hide. Returns false
 * only when neither could be saved.
 */
export async function setShowInSchoolTop(uid: string, show: boolean): Promise<boolean> {
  if (!uid) return false;
  let saved = false;
  try {
    await setDoc(doc(db, 'users', uid), { showInSchoolTop: show }, { merge: true });
    saved = true;
  } catch { /* the API below saves it too */ }
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      const res = await fetch(SCHOOL_STATS_VISIBILITY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ show }),
      });
      if (res.ok) saved = true;
    }
  } catch { /* offline: the nightly run applies the saved field */ }
  return saved;
}
