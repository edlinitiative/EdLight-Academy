jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'undetermined', canAskAgain: true })),
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly', DATE: 'date' },
}));
jest.mock('../../services/pushService', () => ({ registerForPushNotifications: jest.fn(async () => null) }));

import { permissionOfAction, reminderRowLabel } from '../useStudyReminderHour';

describe('Profil "Rappel" row truth (R16 decision 5)', () => {
  it('maps the ask flow to granted / undetermined / denied', () => {
    expect(permissionOfAction('granted')).toBe('granted');
    expect(permissionOfAction('preprompt')).toBe('undetermined');
    expect(permissionOfAction('settings')).toBe('denied');
  });
  it('granted → the hour; never asked → "Activer"; denied → "Désactivé"', () => {
    expect(reminderRowLabel('granted', undefined)).toBe('18 h');
    expect(reminderRowLabel('granted', 19)).toBe('19 h');
    expect(reminderRowLabel('granted', null)).toBe('Désactivé');
    expect(reminderRowLabel('undetermined', 19)).toBe('Activer');
    expect(reminderRowLabel('denied', 19)).toBe('Désactivé');
    expect(reminderRowLabel('undetermined', undefined, true)).toBe('Aktive');
    expect(reminderRowLabel('denied', undefined, true)).toBe('Dezaktive');
  });
});
