/**
 * The study-reminder hour for Profil's "Rappel" row (R14 decision 5): the
 * same setting Mon plan's StudyReminderRow and Réglages use
 * (services/notificationService getStudyReminderHour / setStudyReminder).
 *
 *   const r = useStudyReminderHour();
 *   r.hour     the hour reminders go out at (18 when never chosen), or null when off
 *   r.chosen   the student picked it (false = the 18 h default)
 *   r.label    "18 h" / "Désactivé" (reminderHourLabel)
 *   r.options  the hours offered (STUDY_REMINDER_HOURS)
 *   r.set(h)   save (null = off) and reschedule; asks for permission when
 *              needed and returns that outcome (setStudyReminder)
 */
import { useCallback, useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import useStore from '../contexts/store';
import { getStudyReminderHour, setStudyReminder, reminderHourLabel } from '../services/notificationService';
import { STUDY_REMINDER_HOURS } from '../settings/notificationPermission';
import { DEFAULT_REMINDER_HOUR } from '../utils/planReminders';

export function useStudyReminderHour() {
  const ht = useStore((s) => s.language) === 'ht';
  const [stored, setStored] = useState<number | null | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  // Re-read on focus: Réglages and Mon plan can change the hour while Profil stays mounted.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return undefined;
    let live = true;
    getStudyReminderHour().then((h) => { if (live) { setStored(h); setLoaded(true); } }).catch(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [focused]);
  const set = useCallback(async (hour: number | null) => {
    setStored(hour);
    return setStudyReminder(hour);
  }, []);
  const hour = stored === null ? null : stored ?? DEFAULT_REMINDER_HOUR;
  return { hour, chosen: stored !== undefined, loaded, label: reminderHourLabel(stored, ht), options: STUDY_REMINDER_HOURS, set };
}
