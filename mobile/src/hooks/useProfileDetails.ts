import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { getUserProfile, updateUser } from '../services/firebase';
import { ALL_SCHOOLS, schoolStorageKey } from '../utils/examSchools';
import { readinessTargetOf } from '../utils/readinessTarget';

export { readinessTargetOf };

/**
 * The Profil "À propos de moi" fields that are not already held elsewhere.
 *
 *   matières          users/{uid}.favorite_subjects (subject codes, max 3)
 *   université visée  users/{uid}.target_school, mirrored to the Examens ›
 *                     Université school filter (AsyncStorage schoolStorageKey),
 *                     which is where the student first picks it
 *   filière du Bac    the store's `track` (readiness weighting and the study
 *                     plan read it) plus users/{uid}.track
 *   objectif /20      users/{uid}.target_score (Mon objectif, R4)
 *   minutes par jour  users/{uid}.daily_minutes (Mon objectif, R4); also
 *                     kept on the phone for guests (dailyMinutesKey) so the
 *                     plan can read it without the users doc
 *
 * Classe, école and ville / département already live in the store and the
 * board profile; this hook does not duplicate them. Writes go to the
 * student's own users doc (firestore.rules lets the owner write any field but
 * role / referralCode / referredBy). A local copy keeps the values on screen
 * offline and before the doc loads.
 */
const cacheKey = (uid: string) => `edlight:profileDetails:${uid}`;
/** The student's chosen study minutes per day (any owner), for the plan. */
export const dailyMinutesKey = (uid: string | null | undefined) => `edlight:dailyMinutes:${uid || 'guest'}`;
export const TARGET_SCORES = [10, 11, 12, 13, 14, 15, 16, 17, 18] as const;
export const DAILY_MINUTE_CHOICES = [10, 15, 20, 30, 45, 60] as const;
const validScore = (v: unknown) => (typeof v === 'number' && v >= 10 && v <= 20 ? Math.round(v) : null);
const validMinutes = (v: unknown) => (typeof v === 'number' && v >= 5 && v <= 180 ? Math.round(v) : null);

// The last known Note visée per account, shared by every screen that draws
// the Objectif marker (Home, Examens, Ma préparation) without each one
// reading the users doc. Profil's save and the doc load update it.
const knownTargets = new Map<string, number | null>();
const targetListeners = new Set<() => void>();
function setKnownTarget(uid: string, v: number | null) {
  if (knownTargets.get(uid) === v) return;
  knownTargets.set(uid, v);
  targetListeners.forEach((l) => l());
}

/** The Objectif marker (%) for the signed-in student: Note visée ×5, else 80. */
export function useReadinessTarget(): number {
  const uid = useStore((s) => s.user?.uid ?? null);
  const [score, setScore] = useState<number | null>(uid ? knownTargets.get(uid) ?? null : null);
  useEffect(() => {
    if (!uid) { setScore(null); return undefined; }
    const sync = () => setScore(knownTargets.get(uid) ?? null);
    targetListeners.add(sync);
    if (knownTargets.has(uid)) sync();
    else {
      AsyncStorage.getItem(cacheKey(uid))
        .then((raw) => {
          const c = raw ? JSON.parse(raw) : {};
          if (!knownTargets.has(uid)) setKnownTarget(uid, validScore(c.targetScore));
          sync();
        })
        .catch(() => {});
    }
    return () => { targetListeners.delete(sync); };
  }, [uid]);
  return readinessTargetOf(score);
}

export function useProfileDetails(uid: string | null | undefined) {
  const setTrack = useStore((s) => s.setTrack);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [targetSchool, setTargetSchool] = useState<string | null>(null);
  const [targetScore, setTargetScore] = useState<number | null>(null);
  const [dailyMinutes, setDailyMinutes] = useState<number | null>(null);

  useEffect(() => {
    if (!uid) {
      setSubjects([]); setTargetSchool(null); setTargetScore(null); setDailyMinutes(null);
      // A guest's Temps par jour lives on the phone only (Profil › Mon objectif).
      let alive = true;
      AsyncStorage.getItem(dailyMinutesKey(null))
        .then((v) => { if (alive) setDailyMinutes(validMinutes(v ? Number(v) : null)); })
        .catch(() => {});
      return () => { alive = false; };
    }
    let alive = true;
    (async () => {
      try {
        const [cached, examSchool] = await Promise.all([
          AsyncStorage.getItem(cacheKey(uid)),
          AsyncStorage.getItem(schoolStorageKey(uid)),
        ]);
        if (!alive) return;
        const c = cached ? JSON.parse(cached) : {};
        if (Array.isArray(c.subjects)) setSubjects(c.subjects);
        if (validScore(c.targetScore) != null) setTargetScore(validScore(c.targetScore));
        if (!knownTargets.has(uid)) setKnownTarget(uid, validScore(c.targetScore));
        if (validMinutes(c.dailyMinutes) != null) setDailyMinutes(validMinutes(c.dailyMinutes));
        const local = examSchool && examSchool !== ALL_SCHOOLS ? examSchool : c.targetSchool ?? null;
        setTargetSchool(local);
      } catch { /* a missing cache is fine */ }
      try {
        const doc: any = await getUserProfile(uid);
        if (!alive || !doc) return;
        if (Array.isArray(doc.favorite_subjects)) setSubjects(doc.favorite_subjects.filter((x: unknown) => typeof x === 'string'));
        if (typeof doc.target_school === 'string' && doc.target_school) setTargetSchool((cur) => cur ?? doc.target_school);
        if (validScore(doc.target_score) != null) setTargetScore(validScore(doc.target_score));
        if ('target_score' in doc) {
          setKnownTarget(uid, validScore(doc.target_score));
          AsyncStorage.getItem(cacheKey(uid))
            .then((raw) => AsyncStorage.setItem(cacheKey(uid), JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), targetScore: validScore(doc.target_score) })))
            .catch(() => {});
        }
        if (validMinutes(doc.daily_minutes) != null) {
          setDailyMinutes(validMinutes(doc.daily_minutes));
          AsyncStorage.setItem(dailyMinutesKey(uid), String(validMinutes(doc.daily_minutes))).catch(() => {});
        }
      } catch { /* offline: keep the local copy */ }
    })();
    return () => { alive = false; };
  }, [uid]);

  const persist = useCallback((next: { subjects?: string[]; targetSchool?: string | null; targetScore?: number | null; dailyMinutes?: number | null }) => {
    if (!uid) return;
    AsyncStorage.getItem(cacheKey(uid))
      .then((raw) => AsyncStorage.setItem(cacheKey(uid), JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...next })))
      .catch(() => {});
  }, [uid]);

  const saveSubjects = useCallback(async (codes: string[]) => {
    const clean = codes.slice(0, 3);
    setSubjects(clean);
    persist({ subjects: clean });
    if (uid) await updateUser(uid, { favorite_subjects: clean }).catch(() => {});
  }, [uid, persist]);

  const saveTargetSchool = useCallback(async (key: string | null) => {
    setTargetSchool(key);
    persist({ targetSchool: key });
    if (!uid) return;
    AsyncStorage.setItem(schoolStorageKey(uid), key || ALL_SCHOOLS).catch(() => {});
    await updateUser(uid, { target_school: key }).catch(() => {});
  }, [uid, persist]);

  const saveTrack = useCallback(async (code: string) => {
    setTrack(code);
    if (uid) await updateUser(uid, { track: code }).catch(() => {});
  }, [uid, setTrack]);

  const saveTargetScore = useCallback(async (score: number | null) => {
    const v = validScore(score);
    setTargetScore(v);
    persist({ targetScore: v });
    if (uid) setKnownTarget(uid, v);
    if (uid) await updateUser(uid, { target_score: v }).catch(() => {});
  }, [uid, persist]);

  const saveDailyMinutes = useCallback(async (minutes: number | null) => {
    const v = validMinutes(minutes);
    setDailyMinutes(v);
    persist({ dailyMinutes: v });
    if (v != null) AsyncStorage.setItem(dailyMinutesKey(uid), String(v)).catch(() => {});
    else AsyncStorage.removeItem(dailyMinutesKey(uid)).catch(() => {});
    if (uid) await updateUser(uid, { daily_minutes: v }).catch(() => {});
  }, [uid, persist]);

  return { subjects, targetSchool, targetScore, dailyMinutes, saveSubjects, saveTargetSchool, saveTrack, saveTargetScore, saveDailyMinutes };
}
