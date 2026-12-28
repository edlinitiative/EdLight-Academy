/**
 * The streak counts study (daily, practice / review sets, papers, lessons,
 * course quizzes), never games.
 */
const mockSetDoc = jest.fn(async () => {});
const mockGetDoc = jest.fn(async () => ({ exists: () => true, data: () => ({ currentStreak: 4, longestStreak: 4, lastActivityDate: '2026-12-27', activeDays: ['2026-12-27'], milestones: [], streakFreezes: 0 }) }));
jest.mock('../firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(() => ({})), getDoc: (...a: any[]) => mockGetDoc(...(a as [])), setDoc: (...a: any[]) => mockSetDoc(...(a as [])), serverTimestamp: () => 'ts' }));

import { countsForStreak, streakSourceOfExam, recordActivity } from '../streakService';

beforeAll(() => { jest.useFakeTimers({ now: new Date(2026, 11, 28, 9, 0), doNotFake: ['nextTick', 'setImmediate'] }); });
afterAll(() => jest.useRealTimers());
beforeEach(() => jest.clearAllMocks());

describe('countsForStreak', () => {
  it('study counts, games do not', () => {
    for (const s of ['daily', 'review', 'practice', 'mock', 'lesson', 'course-quiz'] as const) expect(countsForStreak(s)).toBe(true);
    expect(countsForStreak('game')).toBe(false);
    expect(countsForStreak(undefined)).toBe(false);
  });
  it('a paper id says which plan work it was', () => {
    expect(streakSourceOfExam('custom-daily-2026-12-28-abc')).toBe('daily');
    expect(streakSourceOfExam('custom-review-x')).toBe('review');
    expect(streakSourceOfExam('custom-mistakes-x')).toBe('review');
    expect(streakSourceOfExam('custom-similar-x')).toBe('practice');
    expect(streakSourceOfExam('bac-2023-math')).toBe('mock');
  });
});

describe('recordActivity', () => {
  it('a game writes nothing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await recordActivity('u1', 'game');
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});
