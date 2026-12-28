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
  comebackReminder, COMEBACK_REMINDER_ID, notifyAchievement, notifyStreak, notifyLeaderboardRank,
  type PlanReminderSnapshot,
} from '../notificationService';
import { generateCalendar } from '../../utils/studyCalendar';
import { localDateKey } from '../../utils/dailyPractice';

const today = localDateKey();
const snapshot = (): PlanReminderSnapshot => ({
  items: generateCalendar({ today, examDate: '2027-06-28', subjects: ['Physique', 'Chimie'] }).slice(0, 15),
  subjectNames: { Physique: 'Physique', Chimie: 'Chimie' },
  examKind: 'bac',
  examDate: '2027-06-28',
  doneDates: [],
});
const plan = () => mockScheduled.filter((n) => String(n.content.data?.type).startsWith('plan-'));

beforeAll(() => { jest.useFakeTimers({ now: new Date(2026, 11, 28, 9, 0), doNotFake: ['nextTick', 'setImmediate'] }); });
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
    expect(first.content).toMatchObject({ title: 'Entraînement du jour', body: 'Physique · 10 questions · 15 min', data: { type: 'plan-today', date: today } });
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

describe('"On reprend" after 13 days away', () => {
  it('one reminder 13 days out at the student hour, pushed back by every resync, cleared when off', async () => {
    await syncPlanReminders(snapshot(), { force: true });
    const cb = mockScheduled.filter((n) => n.identifier === COMEBACK_REMINDER_ID);
    expect(cb).toHaveLength(1);
    expect(cb[0].content).toMatchObject({ title: 'On reprend', body: '5 questions · 8 min', data: { type: 'plan-today', comeback: true } });
    const at = cb[0].trigger.date as Date;
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2027, 0, 10, 18]);
    await syncPlanReminders(undefined, { force: true });
    expect(mockScheduled.filter((n) => n.identifier === COMEBACK_REMINDER_ID)).toHaveLength(1);
    await setStudyReminder(null);
    expect(mockScheduled.some((n) => n.identifier === COMEBACK_REMINDER_ID)).toBe(false);
  });
  it('comebackReminder is pure and speaks Kreyòl', () => {
    const r = comebackReminder(new Date(2026, 11, 30, 22), 7, true);
    expect(r.title).toBe('Nou rekòmanse');
    expect(r.body).toBe('5 kesyon · 8 min');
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

