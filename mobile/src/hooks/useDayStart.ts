/**
 * useDayStart: Home's record of where the student stood before today's work
 * (utils/homeDay). Read on focus; updated whenever Home has looked at the
 * readiness % and the "à travailler" list (the first % before the daily, a
 * union of the day's chapters). Per owner (uid, else 'guest') and per day.
 */
import React, { useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDateKey } from '../utils/dailyPractice';
import { useSkillStore } from '../services/skillStore';
import { dayStartKey, nextDayStart, parseDayStart, type DayStart, type DayStartItem } from '../utils/homeDay';

export function useDayStart(input: {
  owner: string | null;
  /** The live readiness % once loaded and scored, else null. */
  readiness: number | null;
  /** Mon Bac's /20 estimate when its hero is in estimate mode, else null. */
  estimate20?: number | null;
  dailyDone: boolean;
  work: DayStartItem[];
  /** False until the inputs are settled (skills / readiness still loading). */
  ready: boolean;
}): DayStart | null {
  const date = localDateKey();
  const key = dayStartKey(input.owner, date);
  const [start, setStart] = useState<DayStart | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  // The skills kept on the phone feed the % and the list: never take a
  // "before" from a store that has not been read back yet.
  const [hydrated, setHydrated] = useState(() => useSkillStore.persist?.hasHydrated?.() ?? true);
  useEffect(() => {
    if (hydrated) return undefined;
    const off = useSkillStore.persist?.onFinishHydration?.(() => setHydrated(true));
    if (useSkillStore.persist?.hasHydrated?.()) setHydrated(true);
    return off;
  }, [hydrated]);

  const read = React.useCallback(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => { if (live) { setStart(parseDayStart(raw, date)); setLoaded(key); } })
      .catch(() => { if (live) { setStart(null); setLoaded(key); } });
    return () => { live = false; };
  }, [key, date]);
  useEffect(read, [read]);
  useFocusEffect(read);

  const workSig = input.work.map((w) => w.key).join('|');
  useEffect(() => {
    if (loaded !== key || !input.ready || !hydrated) return;
    const next = nextDayStart(start, { date, readiness: input.readiness, estimate20: input.estimate20 ?? null, dailyDone: input.dailyDone, work: input.work });
    if (!next) return;
    setStart(next);
    AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key, hydrated, input.ready, input.readiness, input.estimate20, input.dailyDone, workSig]);

  return loaded === key ? start : null;
}
