/**
 * Top X % publisher (SPEC-PERCENTILE §2, §4): only a signed-in Bac student with
 * a série and the board switch on publishes; once per local day; the switch
 * off deletes the field.
 */
const store: Record<string, any> = {};
const kv: Record<string, string> = {};

jest.mock('../firebase', () => ({ db: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => (k in kv ? kv[k] : null)),
  setItem: jest.fn(async (k: string, v: string) => { kv[k] = v; }),
  removeItem: jest.fn(async (k: string) => { delete kv[k]; }),
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db: any, ...parts: string[]) => ({ path: parts.join('/') })),
  getDoc: jest.fn(async (ref: any) => ({ exists: () => !!store[ref.path], data: () => store[ref.path] })),
  setDoc: jest.fn(async (ref: any, data: any) => {
    const cur = { ...(store[ref.path] || {}) };
    for (const [k, v] of Object.entries(data)) {
      if (v && (v as any).__delete) delete cur[k]; else cur[k] = v;
    }
    store[ref.path] = cur;
  }),
  deleteField: jest.fn(() => ({ __delete: true })),
}));

import { setDoc } from 'firebase/firestore';
import { publishStanding, withdrawStanding, onBoardVisibilityChanged } from '../standingPublisher';
import { STANDING_VERSION } from '../../../../shared/percentile';

const NOW = Date.UTC(2026, 11, 28, 12);
const ROWS = [
  { subject: 'Mathématiques', pct: 62, questions: 48, lastAt: NOW - 1000 },
  { subject: 'Physique', pct: null, questions: 0, lastAt: 0 },
];
const args = (over: Record<string, unknown> = {}) => ({ exam: 'bac', track: 'SMP', rows: ROWS, now: NOW, dayKey: '2026-12-28', ...over });

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  for (const k of Object.keys(kv)) delete kv[k];
  jest.clearAllMocks();
});

describe('publishStanding', () => {
  it('writes the standing on the student’s own user doc, replacing the whole field', async () => {
    expect(await publishStanding('u1', args())).toBe('written');
    expect(store['users/u1'].examStanding).toEqual({
      v: STANDING_VERSION, exam: 'bac', track: 'SMP', dayKey: '2026-12-28', updatedAtMs: NOW,
      subjects: { Mathématiques: { pct: 62, q: 48, lastAt: NOW - 1000 } },
    });
    expect((setDoc as jest.Mock).mock.calls[0][2]).toEqual({ mergeFields: ['examStanding'] });
  });

  it('guests, no série, a non-Bac exam or an unknown série → no write', async () => {
    expect(await publishStanding(null, args())).toBe('skipped');
    expect(await publishStanding('u1', args({ track: null }))).toBe('skipped');
    expect(await publishStanding('u1', args({ exam: '9e' }))).toBe('skipped');
    expect(await publishStanding('u1', args({ exam: 'concours' }))).toBe('skipped');
    expect(await publishStanding('u1', args({ track: 'PREFAC' }))).toBe('skipped');
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('once per local day', async () => {
    expect(await publishStanding('u1', args())).toBe('written');
    expect(await publishStanding('u1', args())).toBe('skipped');
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(await publishStanding('u1', args({ dayKey: '2026-12-29', now: NOW + 86_400_000 }))).toBe('written');
  });

  it('board switch off → never publishes, deletes a stale field instead', async () => {
    store['users/u1'] = { examStanding: { v: 1 }, grade: 'NS4' };
    store['users/u1/gamification/profile'] = { leaderboard: { optedIn: false } };
    expect(await publishStanding('u1', args())).toBe('withdrawn');
    expect(store['users/u1']).toEqual({ grade: 'NS4' });
  });

  it('a missing profile counts as on (everyone is on the board by default)', async () => {
    expect(await publishStanding('u1', args())).toBe('written');
  });

  it('nothing measured yet → no write, and tries again later the same day', async () => {
    expect(await publishStanding('u1', args({ rows: [{ subject: 'Physique', pct: null, questions: 0 }] }))).toBe('skipped');
    expect(setDoc).not.toHaveBeenCalled();
    expect(await publishStanding('u1', args())).toBe('written');
  });

  it('offline: swallows the error and does not mark the day', async () => {
    (setDoc as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
    expect(await publishStanding('u1', args())).toBe('skipped');
    expect(await publishStanding('u1', args())).toBe('written');
  });
});

describe('withdraw on the Réglages switch', () => {
  it('off deletes the field', async () => {
    await publishStanding('u1', args());
    await onBoardVisibilityChanged('u1', false);
    expect(store['users/u1'].examStanding).toBeUndefined();
  });

  it('on again publishes at the next open, not tomorrow', async () => {
    store['users/u1/gamification/profile'] = { leaderboard: { optedIn: false } };
    expect(await publishStanding('u1', args())).toBe('withdrawn');
    store['users/u1/gamification/profile'] = { leaderboard: { optedIn: true } };
    await onBoardVisibilityChanged('u1', true);
    expect(await publishStanding('u1', args())).toBe('written');
  });

  it('withdrawStanding never throws offline', async () => {
    (setDoc as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
    await expect(withdrawStanding('u1')).resolves.toBeUndefined();
  });
});
