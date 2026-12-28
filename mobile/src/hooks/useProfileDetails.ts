import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { getUserProfile, updateUser } from '../services/firebase';
import { ALL_SCHOOLS, schoolStorageKey } from '../utils/examSchools';

/**
 * The Profil "À propos de moi" fields that are not already held elsewhere.
 *
 *   matières          users/{uid}.favorite_subjects (subject codes, max 3)
 *   université visée  users/{uid}.target_school, mirrored to the Examens ›
 *                     Université school filter (AsyncStorage schoolStorageKey),
 *                     which is where the student first picks it
 *   filière du Bac    the store's `track` (readiness weighting and the study
 *                     plan read it) plus users/{uid}.track
 *
 * Classe, école and ville / département already live in the store and the
 * board profile; this hook does not duplicate them. Writes go to the
 * student's own users doc (firestore.rules lets the owner write any field but
 * role / referralCode / referredBy). A local copy keeps the values on screen
 * offline and before the doc loads.
 */
const cacheKey = (uid: string) => `edlight:profileDetails:${uid}`;

export function useProfileDetails(uid: string | null | undefined) {
  const setTrack = useStore((s) => s.setTrack);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [targetSchool, setTargetSchool] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) { setSubjects([]); setTargetSchool(null); return; }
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
        const local = examSchool && examSchool !== ALL_SCHOOLS ? examSchool : c.targetSchool ?? null;
        setTargetSchool(local);
      } catch { /* a missing cache is fine */ }
      try {
        const doc: any = await getUserProfile(uid);
        if (!alive || !doc) return;
        if (Array.isArray(doc.favorite_subjects)) setSubjects(doc.favorite_subjects.filter((x: unknown) => typeof x === 'string'));
        if (typeof doc.target_school === 'string' && doc.target_school) setTargetSchool((cur) => cur ?? doc.target_school);
      } catch { /* offline: keep the local copy */ }
    })();
    return () => { alive = false; };
  }, [uid]);

  const persist = useCallback((next: { subjects?: string[]; targetSchool?: string | null }) => {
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

  return { subjects, targetSchool, saveSubjects, saveTargetSchool, saveTrack };
}
