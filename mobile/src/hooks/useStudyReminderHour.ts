/**
 * The study-reminder hour for Profil's "Rappel" row (R14 decision 5): the
 * same setting Mon plan's StudyReminderRow and Réglages use
 * (services/notificationService getStudyReminderHour / setStudyReminder).
 *
 *   const r = useStudyReminderHour();
 *   r.hour        the hour reminders go out at (18 when never chosen), or null when off
 *   r.chosen      the student picked it (false = the 18 h default)
 *   r.label       "18 h" / "Désactivé" (reminderHourLabel: the hour setting only)
 *   r.permission  R16 decision 5, where notification permission stands:
 *                 'granted' | 'undetermined' (never asked: tap asks) |
 *                 'denied' (only the system settings can change it).
 *                 From expo-notifications getPermissionsAsync, through
 *                 getNotificationPermissionAction (so an Android "asked once
 *                 already" counts as denied, as the ask flow treats it).
 *                 Re-read on focus and when the app comes back to the front
 *                 (returning from the system settings).
 *   r.rowLabel    the truthful row value: granted → "18 h" (or "Désactivé"
 *                 when the reminder is off), undetermined → "Activer",
 *                 denied → "Bloqué" (R18: told apart from "Désactivé", off by choice)
 *   r.options     the hours offered (STUDY_REMINDER_HOURS)
 *   r.set(h)      save (null = off) and reschedule; asks for permission when
 *                 needed and returns that outcome (setStudyReminder)
 *   r.ask()       ask for permission (explanation sheet first, the OS dialog
 *                 once in the app's life) and schedule the reminders when
 *                 granted; returns the outcome (askForNotifications)
 *   r.openSettings()  this app's page in the system settings (Linking.openSettings)
 *   r.loaded      both the hour and the permission have been read
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import useStore from '../contexts/store';
import {
  getStudyReminderHour, setStudyReminder, reminderHourLabel, getNotificationPermissionAction,
  askForNotifications, openNotificationSettings, syncPlanReminders,
  type NotificationAskResult,
} from '../services/notificationService';
import { STUDY_REMINDER_HOURS, type PermissionAction } from '../settings/notificationPermission';
import { DEFAULT_REMINDER_HOUR } from '../utils/planReminders';

export type ReminderPermission = 'granted' | 'undetermined' | 'denied';

/** The ask flow's action as a plain permission status. Pure. */
export function permissionOfAction(action: PermissionAction): ReminderPermission {
  return action === 'granted' ? 'granted' : action === 'preprompt' ? 'undetermined' : 'denied';
}

/** Profil's "Rappel" value from the permission and the hour setting. Pure. */
export function reminderRowLabel(permission: ReminderPermission, stored: number | null | undefined, ht?: boolean): string {
  if (permission === 'undetermined') return ht ? 'Aktive' : 'Activer';
  // R18: blocked by the OS (the tap opens the system settings) is not the
  // same as turned off by choice (the tap opens the hour picker).
  if (permission === 'denied') return ht ? 'Bloke' : 'Bloqué';
  return reminderHourLabel(stored, ht);
}

export function useStudyReminderHour() {
  const ht = useStore((s) => s.language) === 'ht';
  const [stored, setStored] = useState<number | null | undefined>(undefined);
  const [hourLoaded, setHourLoaded] = useState(false);
  const [permission, setPermission] = useState<ReminderPermission>('undetermined');
  const [permLoaded, setPermLoaded] = useState(false);

  const readPermission = useCallback(async () => {
    try {
      setPermission(permissionOfAction(await getNotificationPermissionAction()));
    } finally {
      setPermLoaded(true);
    }
  }, []);

  // Re-read on focus: Réglages and Mon plan can change the hour while Profil stays mounted.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return undefined;
    let live = true;
    getStudyReminderHour().then((h) => { if (live) { setStored(h); setHourLoaded(true); } }).catch(() => { if (live) setHourLoaded(true); });
    readPermission().catch(() => {});
    return () => { live = false; };
  }, [focused, readPermission]);
  // Back from the system settings: focus does not change, the app state does.
  useEffect(() => {
    if (!focused) return undefined;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') readPermission().catch(() => {}); });
    return () => sub.remove();
  }, [focused, readPermission]);

  const set = useCallback(async (hour: number | null) => {
    setStored(hour);
    const result = await setStudyReminder(hour);
    await readPermission().catch(() => {});
    return result;
  }, [readPermission]);
  const ask = useCallback(async (): Promise<NotificationAskResult> => {
    const result = await askForNotifications('study-reminder');
    if (result === 'granted') await syncPlanReminders(undefined, { force: true });
    await readPermission().catch(() => {});
    return result;
  }, [readPermission]);
  const openSettings = useCallback(() => openNotificationSettings(), []);

  const hour = stored === null ? null : stored ?? DEFAULT_REMINDER_HOUR;
  return {
    hour,
    chosen: stored !== undefined,
    loaded: hourLoaded && permLoaded,
    label: reminderHourLabel(stored, ht),
    permission,
    rowLabel: reminderRowLabel(permission, stored, ht),
    options: STUDY_REMINDER_HOURS,
    set,
    ask,
    openSettings,
  };
}
