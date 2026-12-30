/**
 * api/school-stats-visibility: the "Apparaître parmi les meilleurs de mon
 * école" switch and "Me masquer". Saves the user field the cron reads and,
 * on hide, drops the caller's row from their own school's doc at once.
 */
const mockAuth = jest.fn();
const holder: { db: any } = { db: null };
jest.mock('../_lib/requireAuth', () => ({ requireAuth: (...a: unknown[]) => mockAuth(...a) }));
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => holder.db }));

import handler, { setSchoolTopVisibility } from '../school-stats-visibility';
import { memberTag } from '../../shared/schoolStats';

const WEEK = '2026-W53';

function fakeDb(store: Record<string, any>) {
  const writes: Array<{ path: string; data: any }> = [];
  const snap = (p: string) => ({ exists: store[p] !== undefined, get: (f: string) => store[p]?.[f] });
  const ref = (path: string) => ({
    path,
    get: async () => snap(path),
    set: async (data: any) => { writes.push({ path, data }); store[path] = { ...(store[path] ?? {}), ...data }; },
  });
  const db = {
    doc: ref,
    runTransaction: async (fn: any) => fn({
      get: (r: any) => r.get(),
      update: (r: any, data: any) => { writes.push({ path: r.path, data }); store[r.path] = { ...store[r.path], ...data }; },
    }),
  };
  return { db, writes, store };
}

const school = () => ({
  'users/me/gamification/profile': { leaderboard: { school: 'Lycée Pétion' } },
  'schoolStats/lycee petion': {
    weekId: WEEK,
    topStudents: [
      { tag: memberTag('other', WEEK), alias: 'Autre A.', xpWeek: 300 },
      { tag: memberTag('me', WEEK), alias: 'Moi M.', xpWeek: 200 },
    ],
  },
});

function res() {
  const r: any = { statusCode: 0, body: null, headers: {} };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
  return r;
}

it('hide: saves showInSchoolTop=false and removes only my row', async () => {
  const f = fakeDb(school());
  expect(await setSchoolTopVisibility(f.db as any, 'me', false)).toEqual({ removed: true });
  expect(f.store['users/me']).toEqual({ showInSchoolTop: false });
  expect(f.store['schoolStats/lycee petion'].topStudents.map((s: any) => s.alias)).toEqual(['Autre A.']);
});

it('show: saves the field and never re-adds a row by hand', async () => {
  const f = fakeDb(school());
  expect(await setSchoolTopVisibility(f.db as any, 'me', true)).toEqual({ removed: false });
  expect(f.store['users/me']).toEqual({ showInSchoolTop: true });
  expect(f.writes.map((w) => w.path)).toEqual(['users/me']);
});

it('hide with no school or not listed: only the field', async () => {
  const f = fakeDb({ 'schoolStats/lycee petion': school()['schoolStats/lycee petion'] });
  expect(await setSchoolTopVisibility(f.db as any, 'me', false)).toEqual({ removed: false });
  const g = fakeDb(school());
  expect(await setSchoolTopVisibility(g.db as any, 'stranger', false)).toEqual({ removed: false });
  expect(g.writes.map((w) => w.path)).toEqual(['users/stranger']);
});

it('hide after changing school: removes the row from the doc the cron listed me in (schoolStatsMembers)', async () => {
  const store: Record<string, any> = {
    ...school(),
    // The profile now says another school; the published row is still at Pétion.
    'users/me/gamification/profile': { leaderboard: { school: 'Collège Canado' } },
    'schoolStatsMembers/me': { statsId: 'lycee petion', weekId: WEEK },
    'schoolStats/college canado': { weekId: WEEK, topStudents: [{ tag: memberTag('x', WEEK), alias: 'X' }] },
  };
  const f = fakeDb(store);
  expect(await setSchoolTopVisibility(f.db as any, 'me', false)).toEqual({ removed: true });
  expect(f.store['schoolStats/lycee petion'].topStudents.map((s: any) => s.alias)).toEqual(['Autre A.']);
  expect(f.store['schoolStats/college canado'].topStudents.map((s: any) => s.alias)).toEqual(['X']);
});

it('hide removes the row from both candidate docs when both carry it', async () => {
  const store: Record<string, any> = {
    ...school(),
    'users/me/gamification/profile': { leaderboard: { school: 'Collège Canado' } },
    'schoolStatsMembers/me': { statsId: 'lycee petion', weekId: WEEK },
    'schoolStats/college canado': { weekId: WEEK, topStudents: [{ tag: memberTag('me', WEEK), alias: 'Moi M.' }] },
  };
  const f = fakeDb(store);
  expect(await setSchoolTopVisibility(f.db as any, 'me', false)).toEqual({ removed: true });
  expect(f.store['schoolStats/lycee petion'].topStudents).toHaveLength(1);
  expect(f.store['schoolStats/college canado'].topStudents).toEqual([]);
});

describe('handler', () => {
  it('405 on GET, 400 on a bad body, 200 for a signed-in POST', async () => {
    const r = res();
    await handler({ method: 'GET', headers: {} } as any, r);
    expect(r.statusCode).toBe(405);

    mockAuth.mockResolvedValue('me');
    holder.db = fakeDb(school()).db;
    const r2 = res();
    await handler({ method: 'POST', headers: {}, body: { show: 'no' } } as any, r2);
    expect(r2.statusCode).toBe(400);

    const r3 = res();
    await handler({ method: 'POST', headers: {}, body: { show: false } } as any, r3);
    expect(r3.statusCode).toBe(200);
    expect(r3.body).toEqual({ ok: true, show: false, removed: true });
  });

  it('stops when not signed in (requireAuth already answered)', async () => {
    mockAuth.mockResolvedValue(null);
    const r = res();
    await handler({ method: 'POST', headers: {}, body: { show: false } } as any, r);
    expect(r.statusCode).toBe(0);
  });
});
