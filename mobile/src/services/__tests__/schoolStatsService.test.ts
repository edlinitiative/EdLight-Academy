/** services/schoolStatsService: the public doc read and the "meilleurs de mon école" switch. */
const mockGetDoc = jest.fn();
const mockSetDoc = jest.fn();
jest.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: (...a: unknown[]) => mockGetDoc(...a),
  setDoc: (...a: unknown[]) => mockSetDoc(...a),
}));
jest.mock('../firebase', () => ({ db: {}, auth: { currentUser: { getIdToken: async () => 'tok' } } }));

import { getSchoolStats, getShowInSchoolTop, setShowInSchoolTop, SCHOOL_STATS_VISIBILITY_URL } from '../schoolStatsService';

const snap = (data: any) => ({ exists: () => data !== undefined, data: () => data });

beforeEach(() => {
  mockGetDoc.mockReset();
  mockSetDoc.mockReset();
  (global as any).fetch = jest.fn(async () => ({ ok: true }));
});

it('reads schoolStats/{collectives key}; null when missing, denied or no school', async () => {
  mockGetDoc.mockResolvedValueOnce(snap({ activeThisWeek: 9 }));
  expect(await getSchoolStats('Lycée  Pétion')).toEqual({ activeThisWeek: 9 });
  expect(mockGetDoc.mock.calls[0][0]).toEqual({ path: 'schoolStats/lycee petion' });
  mockGetDoc.mockResolvedValueOnce(snap(undefined));
  expect(await getSchoolStats('X')).toBeNull();
  mockGetDoc.mockRejectedValueOnce(new Error('permission-denied'));
  expect(await getSchoolStats('X')).toBeNull();
  expect(await getSchoolStats('')).toBeNull();
});

it('the switch defaults to on; only an explicit false is off', async () => {
  mockGetDoc.mockResolvedValueOnce(snap({}));
  expect(await getShowInSchoolTop('u1')).toBe(true);
  mockGetDoc.mockResolvedValueOnce(snap({ showInSchoolTop: false }));
  expect(await getShowInSchoolTop('u1')).toBe(false);
  expect(await getShowInSchoolTop(null)).toBe(true);
});

it('saving writes the user field, then tells the server (which drops the row at once)', async () => {
  expect(await setShowInSchoolTop('u1', false)).toBe(true);
  expect(mockSetDoc).toHaveBeenCalledWith({ path: 'users/u1' }, { showInSchoolTop: false }, { merge: true });
  const [url, init] = ((global as any).fetch as jest.Mock).mock.calls[0];
  expect(url).toBe(SCHOOL_STATS_VISIBILITY_URL);
  expect(init.headers.Authorization).toBe('Bearer tok');
  expect(JSON.parse(init.body)).toEqual({ show: false });
});

it('false only when neither the write nor the server saved it', async () => {
  mockSetDoc.mockRejectedValueOnce(new Error('offline'));
  (global as any).fetch = jest.fn(async () => { throw new Error('offline'); });
  expect(await setShowInSchoolTop('u1', false)).toBe(false);
  mockSetDoc.mockResolvedValueOnce(undefined);
  expect(await setShowInSchoolTop('u1', true)).toBe(true);
});
