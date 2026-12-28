/**
 * api/cron-percentiles: auth, the one document it writes (counts only), the
 * board opt-out, and paging past a cap. Firestore is an in-memory fake handed
 * to runPercentiles; the handler's getDb() is mocked so nothing reaches a real
 * project.
 */
const fakeDbHolder: { db: any } = { db: null };
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => fakeDbHolder.db }));

import handler, { runPercentiles, collectStandings } from '../cron-percentiles';
import { STANDING_VERSION } from '../../shared/percentile';

const NOW = Date.UTC(2026, 11, 28, 5, 15);
const DAY = 86_400_000;

type Doc = Record<string, any>;

/** Just enough of the Admin SDK: users query (where > / orderBy / select / startAfter / limit), getAll, doc().set(). */
function fakeDb(users: Record<string, Doc>, profiles: Record<string, Doc> = {}) {
  const writes: Array<{ path: string; data: any }> = [];
  const reads = { users: 0, profiles: 0 };
  const snap = (id: string, data: Doc | undefined) => ({
    id, exists: data !== undefined,
    get: (f: string) => f.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), data),
  });
  const makeQuery = (state: { since: number; after: any; lim: number }) => ({
    where: (_f: string, _op: string, v: number) => makeQuery({ ...state, since: v }),
    orderBy: () => makeQuery(state),
    select: () => makeQuery(state),
    startAfter: (s: any) => makeQuery({ ...state, after: s }),
    limit: (n: number) => makeQuery({ ...state, lim: n }),
    get: async () => {
      const rows = Object.entries(users)
        .filter(([, d]) => (d.examStanding?.updatedAtMs ?? -Infinity) > state.since)
        .sort(([a, x], [b, y]) => x.examStanding.updatedAtMs - y.examStanding.updatedAtMs || a.localeCompare(b));
      let start = 0;
      if (state.after) start = rows.findIndex(([id]) => id === state.after.id) + 1;
      const page = rows.slice(start, start + state.lim);
      reads.users += page.length;
      return { docs: page.map(([id, d]) => snap(id, d)) };
    },
  });
  const db = {
    collection: (path: string) => {
      if (path !== 'users') throw new Error(`unexpected collection ${path}`);
      return makeQuery({ since: -Infinity, after: null, lim: Infinity });
    },
    doc: (path: string) => ({ path, set: async (data: any) => { writes.push({ path, data }); } }),
    getAll: async (...args: any[]) => {
      const opts = args[args.length - 1];
      expect(opts).toEqual({ fieldMask: ['leaderboard'] });
      return args.slice(0, -1).map((ref: any) => {
        reads.profiles += 1;
        const uid = ref.path.split('/')[1];
        return snap(uid, profiles[uid]);
      });
    },
  };
  return { db, writes, reads };
}

const standing = (pct: number, over: Doc = {}) => ({
  examStanding: {
    v: STANDING_VERSION, exam: 'bac', track: 'SMP', dayKey: '2026-12-27', updatedAtMs: NOW - DAY,
    subjects: { Mathématiques: { pct, q: 40, lastAt: NOW - DAY } }, ...over,
  },
  displayName: 'Secret Name', school: 'Secret School', email: 'x@y.z',
});

function users(n: number, from = 0): Record<string, Doc> {
  const out: Record<string, Doc> = {};
  for (let i = 0; i < n; i += 1) out[`u${from + i}`] = standing((i * 7) % 100, { updatedAtMs: NOW - DAY + i });
  return out;
}

function res() {
  const r: any = { statusCode: 0, body: null, headers: {} };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
  return r;
}

describe('cron-percentiles handler', () => {
  const OLD = process.env.CRON_SECRET;
  afterAll(() => { process.env.CRON_SECRET = OLD; });

  it('401 without the cron secret, and when none is configured', async () => {
    process.env.CRON_SECRET = 's3cret';
    const r = res();
    await handler({ method: 'GET', headers: {} } as any, r);
    expect(r.statusCode).toBe(401);
    const r2 = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer wrong' } } as any, r2);
    expect(r2.statusCode).toBe(401);
    delete process.env.CRON_SECRET;
    const r3 = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer ' } } as any, r3);
    expect(r3.statusCode).toBe(401);
  });

  it('runs with the secret and returns counts only', async () => {
    process.env.CRON_SECRET = 's3cret';
    const f = fakeDb(users(60));
    fakeDbHolder.db = f.db;
    const r = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer s3cret' } } as any, r);
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({ ok: true, scanned: 60, optedOut: 0, capped: false, groups: 1 });
  });
});

describe('runPercentiles', () => {
  it('writes ONE aggregate doc: no uid, alias, school or exact value', async () => {
    const f = fakeDb(users(60));
    await runPercentiles(f.db as any, NOW);
    expect(f.writes).toHaveLength(1);
    expect(f.writes[0].path).toBe('siteStats/percentiles');
    const doc = f.writes[0].data;
    expect(doc).toEqual({
      v: STANDING_VERSION, generatedAtMs: NOW, windowDays: 30, minN: 50,
      groups: { 'bac:SMP:Mathématiques': { n: 60, hist: expect.any(Array) } },
    });
    const text = JSON.stringify(doc);
    expect(text).not.toMatch(/u\d+|Secret|x@y\.z|examStanding|displayName/);
  });

  it('skips students whose board switch is off, even with a stale standing', async () => {
    const profiles: Record<string, Doc> = {};
    for (let i = 0; i < 15; i += 1) profiles[`u${i}`] = { leaderboard: { optedIn: false } };
    profiles.u20 = { leaderboard: { optedIn: true } };
    const f = fakeDb(users(60), profiles);
    const out = await runPercentiles(f.db as any, NOW);
    expect(out).toMatchObject({ scanned: 60, optedOut: 15, groups: 0 }); // 45 left: under 50
    expect(f.writes[0].data.groups).toEqual({});
  });

  it('ignores standings older than 7 days (not even read)', async () => {
    const u = users(55);
    for (let i = 0; i < 10; i += 1) u[`u${i}`].examStanding.updatedAtMs = NOW - 8 * DAY;
    const f = fakeDb(u);
    const out = await runPercentiles(f.db as any, NOW);
    expect(out.scanned).toBe(45);
    expect(out.groups).toBe(0);
  });

  it('pages past the page size and stops at the cap', async () => {
    const f = fakeDb(users(130));
    const all = await collectStandings(f.db as any, NOW, { pageSize: 40, cap: 1000 });
    expect(all.standings).toHaveLength(130);
    expect(new Set(all.standings.map((s) => s.uid)).size).toBe(130);
    expect(all.capped).toBe(false);

    const capped = await collectStandings(f.db as any, NOW, { pageSize: 40, cap: 100 });
    expect(capped.standings).toHaveLength(100);
    expect(capped.capped).toBe(true);
  });
});
