import * as Notifications from 'expo-notifications';
import { Platform, Alert, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import {
  decidePermissionAction, prePromptCopy, parseStudyReminder,
  type NotificationAskReason, type NotificationAskResult, type PermissionAction,
} from '../settings/notificationPermission';
import { hasPromptHost, showPrePrompt } from '../settings/notificationPrompt';
import { registerForPushNotifications } from './pushService';
import {
  buildPlanReminders, reviewDueByDay, planReminderId, DEFAULT_REMINDER_HOUR, clampHour, PLAN_REMINDER_TYPES, REMINDER_SEP,
  type PlannedReminder,
} from '../utils/planReminders';
import type { CalendarItem, PlanExamKind } from '../utils/studyCalendar';
import { localDateKey, dailyMinutesFor, COMEBACK_COUNT, todayDailySize, dailySizeKey, parseDailySize, type DailySize } from '../utils/dailyPractice';
import { skillsOf } from './skillStore';
import { weakestChapterTitle } from '../utils/reminderFocus';

export type { NotificationAskReason, NotificationAskResult } from '../settings/notificationPermission';

// ─── Foreground handler ───────────────────────────────────────────────────────
// Controls how notifications appear when the app is in the foreground.
// Call this once at module load (before any component mounts).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const DAILY_REMINDER_KEY = '@edlight:daily_reminder_id';
const NOTIF_ENABLED_KEY = '@edlight:notifications_enabled';
/** Set the moment the OS dialog is shown — it is never shown a second time. */
const OS_PROMPT_SHOWN_KEY = '@edlight:notif_os_prompt_shown';
/** The student's chosen study-reminder hour ('7', '19', …) or 'off'. */
const STUDY_REMINDER_KEY = '@edlight:study_reminder_hour';

// Bilingual copy — same inline t(fr, ht) house pattern as the screens, but we
// read the language from the store directly since we're outside React.
const t = (fr: string, ht: string) => (useStore.getState().language === 'ht' ? ht : fr);

// ─── User preference (source of truth for the Profile toggle) ───────────────

/**
 * Whether notifications are enabled for this user.
 * - '@edlight:notifications_enabled' unset (null) → enabled by default, as long
 *   as the OS permission is granted (notifications work out of the box).
 * - 'false' → user opted out via the Profile toggle.
 * - 'true'  → user explicitly opted in.
 */
export async function areNotificationsEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(NOTIF_ENABLED_KEY);
    if (val === 'false') return false;
    if (val === 'true') return true;
    // Unset — default to enabled when the OS permission is granted.
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/** Persist the user's notifications preference (Profile toggle). */
export async function setNotificationsEnabled(value: boolean): Promise<void> {
  await AsyncStorage.setItem(NOTIF_ENABLED_KEY, String(value));
}

/**
 * Internal guard used by every notify/schedule function:
 * OS permission granted AND the user has not opted out.
 */
async function canNotify(): Promise<boolean> {
  try {
    const [{ status }, pref] = await Promise.all([
      Notifications.getPermissionsAsync(),
      AsyncStorage.getItem(NOTIF_ENABLED_KEY),
    ]);
    return status === 'granted' && pref !== 'false';
  } catch {
    return false;
  }
}

// ─── Permissions ─────────────────────────────────────────────────────────────

/** Android channels must exist before scheduling (and before the Android 13 dialog). */
async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Promise.all([
      Notifications.setNotificationChannelAsync('default', {
        name: 'EdLight Academy',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1B6FE0',
      }),
      Notifications.setNotificationChannelAsync('reminders', {
        name: t("Rappels d'étude", 'Rapèl pou etidye'),
        importance: Notifications.AndroidImportance.DEFAULT,
        description: t('Rappels quotidiens pour vos révisions', 'Rapèl chak jou pou revizyon ou'),
      }),
      Notifications.setNotificationChannelAsync('achievements', {
        name: t('Succès et badges', 'Siksè ak badj'),
        importance: Notifications.AndroidImportance.HIGH,
        description: t('Notifications pour vos accomplissements', 'Notifikasyon pou siksè ou yo'),
      }),
    ]);
  } catch {
    // best-effort
  }
}

async function osPromptShown(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(OS_PROMPT_SHOWN_KEY)) === '1'; } catch { return false; }
}

/**
 * Where the permission stands, as the UI should treat it:
 * 'granted' | 'preprompt' (can still be asked, with our explanation first) |
 * 'settings' (refused — only the system settings can change it).
 */
export async function getNotificationPermissionAction(): Promise<PermissionAction> {
  try {
    const os = await Notifications.getPermissionsAsync();
    return decidePermissionAction(
      { status: os.status, canAskAgain: (os as any).canAskAgain },
      { osPromptShown: await osPromptShown() },
    );
  } catch {
    return 'settings';
  }
}

/**
 * NON-PROMPTING since 2026-10-17 (audit #9). Ensures channels and reports
 * whether permission is already granted; it no longer opens the OS dialog,
 * so the legacy call in App.tsx's auth listener can never surprise a student
 * at sign-in. To ask, use `askForNotifications(reason)`.
 * @deprecated use getNotificationPermissionAction() / askForNotifications().
 */
export async function requestPermissions(): Promise<boolean> {
  await ensureChannels();
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/** Open this app's page in the system settings (iOS + Android). */
export async function openNotificationSettings(): Promise<void> {
  try { await Linking.openSettings(); } catch { /* nothing else to try */ }
}

async function confirmWithStudent(reason: NotificationAskReason, mode: 'ask' | 'settings', body?: string): Promise<boolean> {
  if (hasPromptHost()) return showPrePrompt(reason, mode, body);
  // No sheet mounted (e.g. very early in launch) — a native alert carries the same copy.
  const base = prePromptCopy(reason, mode, useStore.getState().language === 'ht');
  const copy = body && mode === 'ask' ? { ...base, body } : base;
  return new Promise((resolve) => {
    Alert.alert(copy.title, copy.body, [
      { text: copy.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: copy.confirm, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/**
 * THE way to ask for notification permission — call it only from a choice the
 * student just made (audit #9):
 *   - 'study-reminder'  they picked a reminder time (StudyPlanScreen)
 *   - 'arena-event'     they followed an Arena event (Arena screens)
 *   - 'profile'         they switched notifications on in Profile
 *
 * Flow: already granted → 'granted'. Otherwise a short explanation sheet
 * (FR/HT, reason-specific) comes first; the OS dialog is shown only after
 * "Activer", and at most once in the app's life. If permission was refused
 * before, the sheet offers "Ouvrir les réglages" instead and the OS is never
 * re-prompted.
 *
 * On 'granted' the device preference is switched on and this device's push
 * token is registered for the signed-in student. Reminder scheduling stays
 * with the caller (study reminder / Arena alerts / engagement bundle).
 *
 * @param options.offerSettings  default true. Pass false to get 'blocked'
 *   back silently (no sheet) when permission was refused before.
 * @param options.body  replaces the explanation's body with something
 *   concrete ("Demain 18 h : Électricité", reminderPreview).
 */
export async function askForNotifications(
  reason: NotificationAskReason,
  options: { offerSettings?: boolean; body?: string } = {},
): Promise<NotificationAskResult> {
  await ensureChannels();
  const action = await getNotificationPermissionAction();

  if (action === 'granted') {
    await onPermissionGranted();
    return 'granted';
  }

  if (action === 'settings') {
    if (options.offerSettings === false) return 'blocked';
    const open = await confirmWithStudent(reason, 'settings');
    if (open) await openNotificationSettings();
    return 'blocked';
  }

  const yes = await confirmWithStudent(reason, 'ask', options.body);
  if (!yes) return 'declined';

  try { await AsyncStorage.setItem(OS_PROMPT_SHOWN_KEY, '1'); } catch { /* still never re-asked this session */ }
  let granted = false;
  try {
    const res = await Notifications.requestPermissionsAsync();
    granted = res.status === 'granted';
  } catch {
    granted = false;
  }
  if (!granted) return 'denied';
  await onPermissionGranted();
  return 'granted';
}

async function onPermissionGranted(): Promise<void> {
  try { await setNotificationsEnabled(true); } catch { /* best-effort */ }
  const uid = useStore.getState().user?.uid;
  if (uid) {
    registerForPushNotifications(uid).catch(() => {});
  }
}

// ─── Study reminder (the student's own choice of time) ──────────────────────

/**
 * The chosen study-reminder hour: a number, null when explicitly off, or
 * undefined when never chosen (the engagement bundle then uses its 18h default).
 */
export async function getStudyReminderHour(): Promise<number | null | undefined> {
  try { return parseStudyReminder(await AsyncStorage.getItem(STUDY_REMINDER_KEY)); } catch { return undefined; }
}

/** Every reminder Mon plan owns, plus the legacy generic study reminder. */
const PLAN_TYPES = new Set<string>([...PLAN_REMINDER_TYPES, 'study-reminder']);

async function cancelPlanReminders(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => PLAN_TYPES.has((n.content.data as any)?.type))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    await AsyncStorage.removeItem(DAILY_REMINDER_KEY);
  } catch {
    // best-effort
  }
}

// ─── Mon plan reminders ──────────────────────────────────────────────────────

/**
 * What the reminders need from Mon plan, saved by hooks/useStudyCalendar so
 * the plan can be rescheduled outside React (Réglages hour change, sign-in,
 * a finished session) from the last plan the student saw.
 */
export type PlanReminderSnapshot = {
  /** The calendar from today; only the first weeks are used. */
  items: CalendarItem[];
  subjectNames: Record<string, string>;
  examKind: PlanExamKind;
  examDate: string | null;
  schoolShort?: string | null;
  doneDates: string[];
  readiness?: number | null;
};

const PLAN_SNAPSHOT_KEY = '@edlight:plan_reminder_snapshot';
let lastSignature: string | null = null;
let chain: Promise<unknown> = Promise.resolve();

/** Run scheduling jobs one at a time (several screens can ask at once). */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = chain.then(job, job);
  chain = next.catch(() => {});
  return next;
}

async function readSnapshot(): Promise<PlanReminderSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(PLAN_SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as PlanReminderSnapshot) : null;
  } catch {
    return null;
  }
}

/** The reminders the snapshot asks for, at `hour` (pure apart from the store's review map). */
export function plannedFromSnapshot(snap: PlanReminderSnapshot, hour: number, now: Date = new Date()): PlannedReminder[] {
  const done = new Set(snap.doneDates ?? []);
  const state = useStore.getState() as any;
  return buildPlanReminders({
    now,
    hour,
    items: (snap.items ?? []).slice(0, 15),
    isDone: (d) => done.has(d),
    subjectName: (x) => snap.subjectNames?.[x] ?? x,
    examKind: snap.examKind ?? null,
    examDate: snap.examDate ?? null,
    schoolShort: snap.schoolShort ?? null,
    reviewsByDay: reviewDueByDay(state.review ?? {}, now),
    // The weakest tagged chapter of the day's subject, from the skill model
    // as it stands now (rescheduled on every app open, so it stays fresh).
    focusChapter: (subject) => weakestChapterTitle(skillsOf(state.isAuthenticated ? state.user?.uid : null), subject, { ht: state.language === 'ht', now: now.getTime() }),
    readiness: snap.readiness ?? null,
    ht: state.language === 'ht',
  });
}

/**
 * The student's usual set size as useDailyPractice last saw it ("Temps par
 * jour"), else 10 / 15: the reminders sent without a plan say the real size.
 */
async function storedDailySize(): Promise<DailySize> {
  const uid = (useStore.getState() as any).user?.uid ?? null;
  try {
    return parseDailySize(await AsyncStorage.getItem(dailySizeKey(uid)));
  } catch {
    return todayDailySize(null);
  }
}

/** Without any plan yet (Examens never opened): one daily reminder, no emoji. */
async function scheduleFallbackDaily(hour: number, size: DailySize): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: 'plan:today:daily',
    content: {
      title: t('Entraînement du jour', 'Antrènman jodi a'),
      body: t(`${size.count} questions${REMINDER_SEP}${size.minutes} min`, `${size.count} kesyon${REMINDER_SEP}${size.minutes} min`),
      sound: true,
      data: { type: 'plan-today' },
      ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 } as any,
  } as any);
}

// ─── "On reprend": the one reminder that survives a long absence ─────────────

/** Days without opening the app before the "On reprend" reminder fires. */
export const COMEBACK_REMINDER_DAYS = 13;
export const COMEBACK_REMINDER_ID = 'plan:comeback';

/**
 * The "On reprend" reminder: COMEBACK_REMINDER_DAYS after `now` at the
 * student's hour. Plan reminders cover 14 days and are rescheduled only when
 * the app opens, so every open pushes this one back: it fires only after 13
 * days away, the last word before the plan's reminders run out. Data type
 * 'plan-today' (opens today's set, the short comeback set after missed days).
 */
export function comebackReminder(now: Date, hour: number, ht: boolean, usual?: DailySize | null): { id: string; at: Date; title: string; body: string; data: Record<string, unknown> } {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + COMEBACK_REMINDER_DAYS, hour, 0, 0, 0);
  // The set that opens after missed days: the usual one, capped at
  // COMEBACK_COUNT (useDailyPractice todayCount), so the body is its real size.
  const count = Math.min(todayDailySize(usual).count, COMEBACK_COUNT);
  const minutes = dailyMinutesFor(count);
  return {
    id: COMEBACK_REMINDER_ID,
    at,
    title: ht ? 'Nou rekòmanse' : 'On reprend',
    body: ht ? `${count} kesyon${REMINDER_SEP}${minutes} min` : `${count} questions${REMINDER_SEP}${minutes} min`,
    data: { type: 'plan-today', comeback: true },
  };
}

/**
 * Record server-side that this phone sends the daily study reminder itself,
 * so the morning push (api/daily-nudge.ts) can skip it. Written only when it
 * changes, and only for a signed-in student.
 */
async function reportLocalReminder(hour: number | null): Promise<void> {
  const uid = useStore.getState().user?.uid;
  if (!uid) return;
  const key = `@edlight:local_reminder_reported:${uid}`;
  try {
    const value = hour == null ? 'off' : String(hour);
    if ((await AsyncStorage.getItem(key)) === value) return;
    // Lazy: keeps Firebase out of this module's load (and out of unit tests).
    const { saveNotificationPrefs } = require('./firebase');
    await saveNotificationPrefs(uid, { localStudyReminderHour: hour });
    await AsyncStorage.setItem(key, value);
  } catch {
    // retried on the next sync
  }
}

/**
 * (Re)schedule Mon plan's reminders: the next 14 days of plan-today /
 * plan-review / plan-mock plus the J-100 / J-30 / J-7 milestones, at the
 * student's hour (Réglages, 18h by default), nothing when the reminder is
 * off or notifications are not allowed. `snapshot` replaces the saved one;
 * without it the saved plan is reused. Skips the work when nothing changed.
 */
export function syncPlanReminders(snapshot?: PlanReminderSnapshot, opts: { force?: boolean } = {}): Promise<void> {
  return serial(async () => {
    if (snapshot) {
      try { await AsyncStorage.setItem(PLAN_SNAPSHOT_KEY, JSON.stringify(snapshot)); } catch { /* keep going */ }
    }
    const chosen = await getStudyReminderHour();
    if (chosen === null || !(await canNotify())) {
      if (lastSignature !== 'off') { await cancelPlanReminders(); lastSignature = 'off'; }
      if (chosen === null) await reportLocalReminder(null);
      return;
    }
    const hour = clampHour(chosen ?? DEFAULT_REMINDER_HOUR);
    const snap = snapshot ?? (await readSnapshot());
    const planned = snap ? plannedFromSnapshot(snap, hour) : null;
    const size = await storedDailySize();
    const comeback = comebackReminder(new Date(), hour, useStore.getState().language === 'ht', size);
    const signature = JSON.stringify({ hour, lang: useStore.getState().language, comeback: [comeback.at.getTime(), comeback.body], planned: planned?.map((p) => [p.id, p.at.getTime(), p.body]) ?? ['fallback', size.count, size.minutes] });
    if (!opts.force && signature === lastSignature) return;
    await cancelPlanReminders();
    try {
      if (!planned) {
        await scheduleFallbackDaily(hour, size);
      } else {
        for (const p of planned) {
          await Notifications.scheduleNotificationAsync({
            identifier: p.id,
            content: {
              title: p.title,
              body: p.body,
              sound: true,
              data: p.data,
              ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at } as any,
          } as any);
        }
      }
      await Notifications.scheduleNotificationAsync({
        identifier: comeback.id,
        content: {
          title: comeback.title,
          body: comeback.body,
          sound: true,
          data: comeback.data,
          ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: comeback.at } as any,
      } as any);
      lastSignature = signature;
    } catch {
      lastSignature = null; // try again next time
    }
    await reportLocalReminder(hour);
  });
}

/**
 * Today's plan item is done: silence its reminder right away (and keep it
 * silent on the next resync from the saved plan).
 */
export function markPlanDayDone(date: string = localDateKey()): Promise<void> {
  return serial(async () => {
    const snap = await readSnapshot();
    if (snap && !snap.doneDates?.includes(date)) {
      snap.doneDates = [...(snap.doneDates ?? []), date].slice(-60);
      try { await AsyncStorage.setItem(PLAN_SNAPSHOT_KEY, JSON.stringify(snap)); } catch { /* best-effort */ }
    }
    try {
      await Promise.all([
        Notifications.cancelScheduledNotificationAsync(planReminderId('plan-today', date)),
        Notifications.cancelScheduledNotificationAsync(planReminderId('plan-review', date)),
      ]);
    } catch { /* best-effort */ }
    lastSignature = null;
  });
}

const SESSION_ASK_KEY = '@edlight:notif_after_first_session';

/**
 * The permission moment (Ted, 2026-12-28): after the student's FIRST finished
 * session, never at launch. Once in the app's life; the usual explanation
 * sheet comes first (askForNotifications). Skipped when the reminder was
 * switched off on purpose or permission was refused before.
 */
export async function maybeAskAfterFirstSession(opts: { preview?: string } = {}): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(SESSION_ASK_KEY)) === '1') return;
    await AsyncStorage.setItem(SESSION_ASK_KEY, '1');
    if ((await getStudyReminderHour()) === null) return;
    const action = await getNotificationPermissionAction();
    if (action === 'settings') return;
    const result = action === 'granted'
      ? 'granted'
      : await askForNotifications('study-reminder', { offerSettings: false, ...(opts.preview ? { body: opts.preview } : {}) });
    if (result === 'granted') await syncPlanReminders(undefined, { force: true });
  } catch {
    // best-effort
  }
}

/**
 * The reminder as the student will get it: "Demain 18 h : Électricité"
 * (Kreyòl "Demen 18 è : …"); without a chapter, "Demain 18 h : Entraînement
 * du jour". Pure. `chapter` should come from tomorrowReminderTopic (the
 * same source as the real notification).
 */
export function reminderPreview({ hour, chapter, ht }: { hour?: number | null; chapter?: string | null; ht?: boolean }): string {
  const h = clampHour(hour ?? DEFAULT_REMINDER_HOUR);
  const what = (chapter ?? '').trim() || (ht ? 'Antrènman jodi a' : 'Entraînement du jour');
  return ht ? `Demen ${h} è : ${what}` : `Demain ${h} h : ${what}`;
}

/**
 * What tomorrow's real reminder names (R16 decision 4): the `topic` of
 * tomorrow's plan-today / plan-review reminder as plannedFromSnapshot builds
 * it at `hour` (the weakest chapter of tomorrow's subject, else the subject,
 * "Bac blanc", …). Without a plan, or nothing planned tomorrow, the
 * fallback reminder's title "Entraînement du jour". Pure apart from the
 * store (plannedFromSnapshot).
 */
export function tomorrowReminderTopic(snap: PlanReminderSnapshot | null | undefined, hour: number | null | undefined, now: Date = new Date()): string {
  const ht = (useStore.getState() as any).language === 'ht';
  const fallback = ht ? 'Antrènman jodi a' : 'Entraînement du jour';
  if (!snap) return fallback;
  const tomorrow = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const planned = plannedFromSnapshot(snap, clampHour(hour ?? DEFAULT_REMINDER_HOUR), now);
  const p = planned.find((x) => x.data.date === tomorrow && (x.data.type === 'plan-today' || x.data.type === 'plan-review'));
  return (p?.topic ?? '').trim() || fallback;
}

/** Profil's "Rappel" value: "18 h" (never chosen = the 18 h default), "Désactivé" when off. Pure. */
export function reminderHourLabel(hour: number | null | undefined, ht?: boolean): string {
  if (hour === null) return ht ? 'Dezaktive' : 'Désactivé';
  const h = clampHour(hour ?? DEFAULT_REMINDER_HOUR);
  return ht ? `${h} è` : `${h} h`;
}

/**
 * R14 decision 5: the permission moment on the diagnostic's result day, with
 * the concrete reminder ("Demain 18 h : <chapitre>", at the student's hour).
 * R16 decision 4: the chapter is tomorrowReminderTopic, from the saved plan
 * exactly as the notification will be built (`chapter` is ignored; kept so
 * older callers compile).
 * The same once-in-the-app's-life ask as maybeAskAfterFirstSession (it IS
 * that ask, earlier); nothing when the reminder was switched off on purpose.
 * Call it from Home once the result is on screen (not over a modal).
 */
export async function maybeAskOnDiagnosticDay(_opts: { chapter?: string | null } = {}): Promise<void> {
  try {
    const hour = await getStudyReminderHour();
    if (hour === null) return;
    const ht = useStore.getState().language === 'ht';
    const chapter = tomorrowReminderTopic(await readSnapshot(), hour);
    await maybeAskAfterFirstSession({ preview: reminderPreview({ hour, chapter, ht }) });
  } catch {
    // best-effort
  }
}

/**
 * Save the student's study-reminder choice and (re)schedule Mon plan's
 * reminders. `hour` null = off. Asks for permission through
 * askForNotifications when needed; returns that outcome ('granted' when the
 * reminders are now scheduled). The choice is saved even when permission is
 * not granted, so it applies the moment notifications are enabled later.
 */
export async function setStudyReminder(hour: number | null): Promise<NotificationAskResult | 'off'> {
  try { await AsyncStorage.setItem(STUDY_REMINDER_KEY, hour == null ? 'off' : String(hour)); } catch { /* keep going */ }
  if (hour == null) {
    await syncPlanReminders(undefined, { force: true });
    return 'off';
  }
  const result = await askForNotifications('study-reminder');
  if (result !== 'granted') return result;
  // The student explicitly asked for this reminder — it is an opt-in even if
  // the notifications switch had been off.
  try { await AsyncStorage.setItem(NOTIF_ENABLED_KEY, 'true'); } catch { /* best-effort */ }
  await syncPlanReminders(undefined, { force: true });
  return 'granted';
}

// ─── Immediate notifications ──────────────────────────────────────────────────

export async function notifyAchievement(_userId: string, achievement: any): Promise<void> {
  if (!(await canNotify())) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('Nouveau succès', 'Nouvo siksè'),
      body: t(`Tu as gagné le badge « ${achievement.name} ».`, `Ou genyen badj « ${achievement.name} ».`),
      sound: true,
      data: { type: 'achievement', badgeId: achievement.badgeId },
      ...(Platform.OS === 'android' ? { channelId: 'achievements' } : {}),
    },
    trigger: null,
  });
}

export async function notifyStreak(_userId: string, streakDays: number): Promise<void> {
  if (!(await canNotify())) return;

  const messages: Record<number, string> = {
    7: t("7 jours d'étude d'affilée.", '7 jou etid youn apre lòt.'),
    30: t('30 jours de révision d’affilée.', '30 jou revizyon youn apre lòt.'),
    100: t('100 jours de série.', '100 jou seri.'),
  };
  const body = messages[streakDays]
    ?? t(`${streakDays} jours de série.`, `${streakDays} jou seri.`);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('Série en cours', 'Seri ou an mach'),
      body,
      sound: true,
      data: { type: 'streak', streakDays },
      ...(Platform.OS === 'android' ? { channelId: 'achievements' } : {}),
    },
    trigger: null,
  });
}

// ─── Engagement reminder bundle ───────────────────────────────────────────────
// A recurring set of re-engagement nudges to bring students back, centred on the
// daily quiz/défi and the weekly leaderboard. Copy rotates by weekday so the
// notifications never feel repetitive.

const android = (channelId: string) =>
  Platform.OS === 'android' ? ({ channelId } as const) : ({} as const);

/** Data.type values owned by the engagement bundle — cleared before rescheduling.
 *  'daily-quiz' / 'trivia-reminder' / 'study-reminder' are the retired weekday
 *  nudges and generic reminder: still cleared from phones that have them. */
const ENGAGEMENT_TYPES = new Set(['study-reminder', 'daily-quiz', 'leaderboard', 'trivia-reminder']);

/** Cancel every reminder owned by the engagement bundle. */
export async function cancelEngagementReminders(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => ENGAGEMENT_TYPES.has((n.content.data as any)?.type))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    await AsyncStorage.removeItem(DAILY_REMINDER_KEY);
  } catch {
    // best-effort
  }
}

/**
 * Schedule the recurring set. Idempotent — cancels the previous bundle first,
 * so it's safe to call on sign-in, on toggling notifications on, and on a
 * language change (to refresh the copy).
 *
 * Cadence (Ted, 2026-12-28: one specific daily reminder, not generic nudges):
 *   • Mon plan — ONE reminder a day at the student's hour with today's item
 *     ("10 questions de Physique / 15 min"), silent once it is done, plus the
 *     mock-eve and J-100 / J-30 / J-7 alerts (syncPlanReminders)
 *   • Weekly leaderboard kickoff — Monday 09:00 → Classement (leaderboard)
 *   • Weekly last-chance — Sunday 19:00 → Classement (leaderboard)
 * The 06:00 weekday défi nudges are gone (the défi lives in Jeux).
 */
export async function scheduleEngagementReminders(): Promise<void> {
  if (!(await canNotify())) return;
  await cancelEngagementReminders();

  const WEEKLY = Notifications.SchedulableTriggerInputTypes.WEEKLY;

  await syncPlanReminders(undefined, { force: true });

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('Nouveau classement', 'Nouvo klasman'),
      body: t(
        'Nouvelle semaine, nouvelle chance de grimper.',
        'Nouvo semèn, nouvo chans pou monte.',
      ),
      sound: true,
      data: { type: 'leaderboard' },
      ...android('reminders'),
    },
    trigger: { type: WEEKLY, weekday: 2, hour: 9, minute: 0 } as any,
  });
  await Notifications.scheduleNotificationAsync({
    content: {
      title: t('Dernière chance', 'Dènye chans'),
      body: t(
        'Le classement se termine ce soir.',
        'Klasman an fini aswè a.',
      ),
      sound: true,
      data: { type: 'leaderboard' },
      ...android('reminders'),
    },
    trigger: { type: WEEKLY, weekday: 1, hour: 19, minute: 0 } as any,
  });
}

/** Notify that the user has moved up on the leaderboard (best-effort). */
export async function notifyLeaderboardRank(rank: number): Promise<void> {
  if (!(await canNotify())) return;
  if (rank > 10) return; // only notify for top 10

  const top = rank <= 3 ? '3' : '10';
  await Notifications.scheduleNotificationAsync({
    content: {
      title: t(`Tu es #${rank} du classement`, `Ou #${rank} nan klasman an`),
      body: t(
        `Continue ainsi pour rester dans le top ${top} cette semaine.`,
        `Kontinye konsa pou rete nan top ${top} semèn sa a.`,
      ),
      sound: false,
      data: { type: 'leaderboard' },
      ...(Platform.OS === 'android' ? { channelId: 'default' } : {}),
    },
    trigger: null,
  });
}

// ─── Bac blanc sitting (Mon Bac phase 2) ─────────────────────────────────────

/** Notification `data.type` of the Bac blanc sitting alerts (T−15 min, T−0). */
export const SITTING_ALERT_TYPE = 'bac-blanc-sitting';
export const SITTING_ALERT_IDS = ['bacblanc:t-15', 'bacblanc:t-0'] as const;

/**
 * The two alerts of a timed Bac blanc paper: 15 minutes left, then time up.
 * Scheduled at the start of the sitting, only if notifications are allowed
 * (never asks from here); a time already past is skipped. Tapping opens the
 * Examens tab. One sitting at a time: scheduling replaces the previous pair.
 */
export async function scheduleSittingAlerts(deadlineMs: number, opts: { paper?: string; now?: number } = {}): Promise<void> {
  await cancelSittingAlerts();
  if (!Number.isFinite(deadlineMs) || !(await canNotify())) return;
  const now = opts.now ?? Date.now();
  const paper = opts.paper ? `${opts.paper} : ` : '';
  const plan: Array<{ id: string; at: number; title: string; body: string }> = [
    { id: SITTING_ALERT_IDS[0], at: deadlineMs - 15 * 60_000, title: t('Bac blanc', 'Bak blan'), body: `${paper}${t('il reste 15 min', 'rete 15 min')}` },
    { id: SITTING_ALERT_IDS[1], at: deadlineMs, title: t('Bac blanc', 'Bak blan'), body: `${paper}${t('temps écoulé, copie remise', 'tan an fini, kopi a remèt')}` },
  ];
  try {
    await ensureChannels();
    for (const p of plan) {
      if (p.at <= now + 1000) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: {
          title: p.title,
          body: p.body,
          sound: true,
          data: { type: SITTING_ALERT_TYPE, tab: 'exams' },
          ...(Platform.OS === 'android' ? { channelId: 'default' } : {}),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.at) } as any,
      } as any);
    }
  } catch {
    // best-effort
  }
}

/** The paper was handed in or abandoned: drop its alerts. */
export async function cancelSittingAlerts(): Promise<void> {
  try {
    await Promise.all(SITTING_ALERT_IDS.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
  } catch {
    // best-effort
  }
}
