import AsyncStorage from '@react-native-async-storage/async-storage';

const mockScheduled: { identifier: string; content: any; trigger: any }[] = [];
const mockPerm = { status: 'granted', canAskAgain: true };

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ ...mockPerm })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  setNotificationChannelAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn(async () => mockScheduled.map((n) => ({ identifier: n.identifier, content: n.content }))),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    const i = mockScheduled.findIndex((n) => n.identifier === id);
    if (i >= 0) mockScheduled.splice(i, 1);
  }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => { mockScheduled.length = 0; }),
  scheduleNotificationAsync: jest.fn(async (req: any) => {
    const identifier = req.identifier ?? `n${mockScheduled.length + 1}`;
    mockScheduled.push({ identifier, content: req.content, trigger: req.trigger });
    return identifier;
  }),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly', DATE: 'date' },
}));
jest.mock('../pushService', () => ({ registerForPushNotifications: jest.fn(async () => null) }));

import * as Notifications from 'expo-notifications';
import useStore from '../../contexts/store';
import {
  syncPlanReminders, markPlanDayDone, scheduleEngagementReminders, setStudyReminder, maybeAskAfterFirstSession,
  reminderPreview, reminderHourLabel, maybeAskOnDiagnosticDay, tomorrowReminderTopic, plannedFromSnapshot,
  comebackReminder, COMEBACK_REMINDER_ID, notifyAchievement, notifyStreak, notifyLeaderboardRank,
  type PlanReminderSnapshot,
} from '../notificationService';
import { generateCalendar } from '../../utils/studyCalendar';
import { localDateKey } from '../../utils/dailyPractice';
import { planReminderId, REMINDER_SEP } from '../../utils/planReminders';

// The suite's fixed clock (below): the plan is built for THAT day, not the
// machine's (module scope runs before beforeAll's fake timers).
const NOW = new Date(2026, 11, 28, 9, 0);
const today = localDateKey(NOW);
const snapshot = (): PlanReminderSnapshot => ({
  items: generateCalendar({ today, examDate: '2027-06-28', subjects: ['Physique', 'Chimie'] }).slice(0, 15),
  subjectNames: { Physique: 'Physique', Chimie: 'Chimie' },
  examKind: 'bac',
  examDate: '2027-06-28',
  doneDates: [],
});
const plan = () => mockScheduled.filter((n) => String(n.content.data?.type).startsWith('plan-'));

beforeAll(() => { jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] }); });
afterAll(() => jest.useRealTimers());
beforeEach(async () => {
  await AsyncStorage.clear();
  mockScheduled.length = 0;
  mockPerm.status = 'granted';
  useStore.setState({ language: 'fr' } as any);
  jest.clearAllMocks();
});

describe('syncPlanReminders', () => {
  it('schedules today’s specific item at 18h by default with a stable id, as date triggers', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    const first = plan().find((n) => n.identifier === `plan:today:${today}`)!;
    expect(first.content).toMatchObject({ title: 'Entraînement du jour', body: 'Physique / 10 questions / 15 min', data: { type: 'plan-today', date: today } });
    expect(first.trigger.type).toBe('date');
    expect((first.trigger.date as Date).getHours()).toBe(18);
    expect(plan().length).toBeLessThanOrEqual(40); // well under iOS's 64 pending
  });

  it('is idempotent: same plan, nothing rescheduled', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    const n = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.length;
    await syncPlanReminders(snapshot());
    expect((Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.length).toBe(n);
  });

  it('done = silence: today’s reminder is cancelled and stays off on resync', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    await markPlanDayDone(today);
    expect(plan().some((n) => n.identifier === `plan:today:${today}`)).toBe(false);
    await syncPlanReminders(undefined, { force: true });
    expect(plan().some((n) => n.identifier === `plan:today:${today}`)).toBe(false);
    expect(plan().some((n) => n.content.data.type === 'plan-today')).toBe(true);
  });

  it('follows the chosen hour, and nothing when switched off', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    await setStudyReminder(7);
    expect((plan().find((n) => n.content.data.type === 'plan-today')!.trigger.date as Date).getHours()).toBe(7);
    await setStudyReminder(null);
    expect(plan()).toHaveLength(0);
  });

  it('nothing without permission', async () => {
    mockPerm.status = 'denied';
    await syncPlanReminders(snapshot(), { force: true });
    expect(plan()).toHaveLength(0);
  });
});

describe('scheduleEngagementReminders', () => {
  it('no more weekday défi nudges or emoji: the plan + two weekly leaderboard alerts', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    await scheduleEngagementReminders();
    expect(mockScheduled.some((n) => n.content.data?.type === 'daily-quiz')).toBe(false);
    expect(mockScheduled.filter((n) => n.content.data?.type === 'leaderboard')).toHaveLength(2);
    for (const n of mockScheduled) expect(`${n.content.title}${n.content.body}`).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(plan().length).toBeGreaterThan(0);
  });
});

describe('maybeAskAfterFirstSession', () => {
  it('asks once in the app’s life', async () => {
    mockPerm.status = 'granted';
    await maybeAskAfterFirstSession();
    expect(await AsyncStorage.getItem('@edlight:notif_after_first_session')).toBe('1');
    const calls = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.length;
    await maybeAskAfterFirstSession();
    expect((Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.length).toBe(calls);
  });
});

describe('R14 decision 5: the ask on the diagnostic day, with the concrete reminder', () => {
  const { usePromptState, registerPromptHost } = require('../../settings/notificationPrompt');
  it('reminderPreview / reminderHourLabel', () => {
    expect(reminderPreview({ hour: 18, chapter: 'Électricité' })).toBe('Demain 18 h : Électricité');
    expect(reminderPreview({ hour: undefined, chapter: null })).toBe('Demain 18 h : Entraînement du jour');
    expect(reminderPreview({ hour: 7, chapter: 'Suites', ht: true })).toBe('Demen 7 è : Suites');
    expect(reminderHourLabel(undefined)).toBe('18 h');
    expect(reminderHourLabel(19)).toBe('19 h');
    expect(reminderHourLabel(null)).toBe('Désactivé');
    expect(reminderHourLabel(null, true)).toBe('Dezaktive');
  });
  it('shows "Demain <hour> h : <what tomorrow’s notification names>" in the sheet, once in the app’s life', async () => {
    await AsyncStorage.removeItem('@edlight:notif_after_first_session');
    await AsyncStorage.setItem('@edlight:study_reminder_hour', '19');
    await AsyncStorage.removeItem('@edlight:notif_os_prompt_shown');
    // The real reminders, from the saved plan (R16 decision 4).
    await syncPlanReminders(snapshot(), { force: true });
    const d = new Date();
    const tomorrow = localDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    const real = mockScheduled.find((n) => n.identifier === planReminderId('plan-today', tomorrow));
    expect(real).toBeTruthy();
    mockPerm.status = 'undetermined';
    mockPerm.canAskAgain = true;
    const unregister = registerPromptHost();
    const p = maybeAskOnDiagnosticDay({ chapter: 'Électricité' });
    for (let i = 0; i < 50 && !usePromptState.getState().request; i++) await new Promise((r) => setImmediate(r));
    const req = usePromptState.getState().request;
    const what = String(req?.body).replace(/^Demain 19 h : /, '');
    expect(req?.body).toBe(`Demain 19 h : ${what}`);
    // The preview names what the notification names: its title, or its body's chapter / subject.
    expect([real!.content.title, String(real!.content.body).split(REMINDER_SEP)[0]]).toContain(what);
    expect(what).not.toBe('Électricité');
    req.resolve(false);
    await p;
    unregister();
    expect(await AsyncStorage.getItem('@edlight:notif_after_first_session')).toBe('1');
    // Already asked: no second sheet.
    await maybeAskOnDiagnosticDay({ chapter: 'Suites' });
    expect(usePromptState.getState().request).toBeNull();
    mockPerm.status = 'granted';
  });
  it('tomorrowReminderTopic: tomorrow’s reminder topic, the weakest chapter when known, else "Entraînement du jour"', () => {
    expect(tomorrowReminderTopic(null, 18)).toBe('Entraînement du jour');
    useStore.setState({ language: 'ht' } as any);
    expect(tomorrowReminderTopic(undefined, 18)).toBe('Antrènman jodi a');
    useStore.setState({ language: 'fr' } as any);
    const snap = snapshot();
    const d = new Date();
    const tomorrow = localDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    const p = plannedFromSnapshot(snap, 18).find((x) => x.id === planReminderId('plan-today', tomorrow))!;
    expect(tomorrowReminderTopic(snap, 18)).toBe(p.topic);
    expect(p.body.startsWith(p.topic) || p.title === p.topic).toBe(true);
    // Nothing planned tomorrow (done): the fallback.
    expect(tomorrowReminderTopic({ ...snap, items: snap.items.filter((i) => i.date !== tomorrow) }, 18)).toBe('Entraînement du jour');
  });
  it('nothing when the reminder was switched off on purpose', async () => {
    await AsyncStorage.removeItem('@edlight:notif_after_first_session');
    await AsyncStorage.setItem('@edlight:study_reminder_hour', 'off');
    await maybeAskOnDiagnosticDay({ chapter: 'Électricité' });
    expect(await AsyncStorage.getItem('@edlight:notif_after_first_session')).toBeNull();
    await AsyncStorage.removeItem('@edlight:study_reminder_hour');
  });
});

describe('"On reprend" after 13 days away', () => {
  it('one reminder 13 days out at the student hour, pushed back by every resync, cleared when off', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    const cb = mockScheduled.filter((n) => n.identifier === COMEBACK_REMINDER_ID);
    expect(cb).toHaveLength(1);
    expect(cb[0].content).toMatchObject({ title: 'On reprend', body: '5 questions / 8 min', data: { type: 'plan-today', comeback: true } });
    const at = cb[0].trigger.date as Date;
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2027, 0, 10, 18]);
    await syncPlanReminders(undefined, { force: true });
    expect(mockScheduled.filter((n) => n.identifier === COMEBACK_REMINDER_ID)).toHaveLength(1);
    await setStudyReminder(null);
    expect(mockScheduled.some((n) => n.identifier === COMEBACK_REMINDER_ID)).toBe(false);
  });
  it('comebackReminder says the real size: the usual set capped at 5', () => {
    expect(comebackReminder(new Date(2026, 11, 30, 22), 7, false, { count: 20, minutes: 30 }).body).toBe('5 questions / 8 min');
    expect(comebackReminder(new Date(2026, 11, 30, 22), 7, false, null).body).toBe('5 questions / 8 min');
  });
  it('the reminder sent without a plan says the student\'s real daily size', async () => {
    await AsyncStorage.setItem('edlight:daily-size:guest', JSON.stringify({ count: 20, minutes: 30 }));
    await syncPlanReminders(undefined, { force: true });
    const daily = mockScheduled.find((n) => n.identifier === 'plan:today:daily')!;
    expect(daily.content.body).toBe('20 questions / 30 min');
    await AsyncStorage.removeItem('edlight:daily-size:guest');
    await syncPlanReminders(undefined, { force: true });
    expect(mockScheduled.find((n) => n.identifier === 'plan:today:daily')!.content.body).toBe('10 questions / 15 min');
  });
  it('comebackReminder is pure and speaks Kreyòl', () => {
    const r = comebackReminder(new Date(2026, 11, 30, 22), 7, true);
    expect(r.title).toBe('Nou rekòmanse');
    expect(r.body).toBe('5 kesyon / 8 min');
    expect([r.at.getMonth(), r.at.getDate(), r.at.getHours()]).toEqual([0, 12, 7]);
  });
});

describe('immediate notifications carry no emoji', () => {
  it('achievement, streak, leaderboard', async () => {
    await notifyAchievement('u', { name: 'Assidu', icon: '🏅', badgeId: 'b' });
    await notifyStreak('u', 7);
    await notifyStreak('u', 12);
    await notifyLeaderboardRank(1);
    expect(mockScheduled.length).toBe(4);
    for (const n of mockScheduled) expect(`${n.content.title}${n.content.body}`).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});


describe('plan reminder names the weakest chapter from the skill model (R10)', () => {
  it('"<chapitre> / 10 questions / 15 min" for the guest who has tagged answers', () => {
    const { plannedFromSnapshot } = require('../notificationService');
    const { useSkillStore } = require('../skillStore');
    const { loadQuestionChapters, resetQuestionChapters } = require('../../data/questionChapters');
    const { applySkillAnswer } = require('../../utils/skills');
    loadQuestionChapters({ chapters: {}, taxonomy: { 'PHYS:4': { subject: 'Physique', title: 'Électricité', titleHt: 'Elektrisite' } } });
    let rec: any;
    [false, false, true, false].forEach((c, i) => { rec = applySkillAnswer(rec, { qid: `p${i}`, correct: c, at: Date.now() - 1000 + i, context: 'daily' }, { subject: 'Physique', chapterId: 'PHYS:4' }); });
    useSkillStore.setState({ byOwner: { guest: { 'PHYS:4': rec } } });
    useStore.setState({ isAuthenticated: false, user: null, review: {} } as any);
    try {
      const planned = plannedFromSnapshot(snapshot(), 18, new Date(2026, 11, 28, 9, 0));
      const first = planned.find((p: any) => p.id === `plan:today:${today}`);
      expect(first.body).toBe('Électricité / 10 questions / 15 min');
    } finally {
      useSkillStore.setState({ byOwner: {} });
      resetQuestionChapters();
    }
  });
});
