/**
 * Mon école goal base: last week's school collectives, read from the same
 * endpoint as this week's progress. Only an answer for exactly that week is
 * used; an endpoint that ignores `week` (answers with the current week) gives
 * no base, so the goal hides instead of showing this week's total as a target.
 */
import { getClosedWeekCollectives } from '../leaderboardService';

jest.mock('../firebase', () => ({ auth: {}, db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(), collection: jest.fn(), getDoc: jest.fn(), getDocs: jest.fn(), setDoc: jest.fn(),
  serverTimestamp: jest.fn(), increment: jest.fn(), query: jest.fn(), orderBy: jest.fn(), limit: jest.fn(),
}));

const groups = [{ key: 'lycee test', label: 'Lycée Test', totalXp: 1200, members: 11, avgXp: 109, rank: 1, topMembers: [] }];
const answer = (body: any, ok = true) => jest.fn().mockResolvedValue({ ok, json: async () => body });

afterEach(() => { (global as any).fetch = undefined; jest.restoreAllMocks(); });

describe('getClosedWeekCollectives', () => {
  it('one request to the collectives endpoint, for that week, school field', async () => {
    const f = answer({ ok: true, weekId: '2026-W52', groups });
    (global as any).fetch = f;
    await expect(getClosedWeekCollectives('school', '2026-W52')).resolves.toEqual(groups);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toMatch(/\/api\/leaderboard\/collectives\?field=school&period=week&week=2026-W52$/);
  });

  it('an answer for another week (endpoint ignored `week`) is never used', async () => {
    (global as any).fetch = answer({ ok: true, weekId: '2026-W53', groups });
    await expect(getClosedWeekCollectives('school', '2026-W52')).resolves.toBeNull();
  });

  it('unavailable → null (goal hidden)', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (global as any).fetch = answer({}, false);
    await expect(getClosedWeekCollectives('school', '2026-W52')).resolves.toBeNull();
    (global as any).fetch = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(getClosedWeekCollectives('school', '2026-W52')).resolves.toBeNull();
  });
});
