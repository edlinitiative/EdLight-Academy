/**
 * api/cron-school-stats: auth, which documents it reads (nothing per student
 * below the k threshold), what it writes (aggregates only), the opt-outs, the
 * public-tournament filter and the stale-document clean-up. Firestore is an
 * in-memory fake; getDb() is mocked so nothing reaches a real project.
 */
const fakeDbHolder: { db: any } = { db: null };
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => fakeDbHolder.db }));

import handler, { runSchoolStats, weekIdOf } from '../cron-school-stats';
import { memberTag } from '../../shared/schoolStats';

const NOW = Date.UTC(2026, 11, 29, 4, 40); // Tuesday
const DAY = 86_400_000;
const WEEK = weekIdOf(new Date(NOW - DAY));

type Doc = Record<string, any>;

function fakeDb(store: Record<string, Doc>) {
  const reads: string[] = [];
  const sets: Array<{ path: string; data: any }> = [];
  const deletes: string[] = [];
  const snap = (path: string, data: Doc | undefined) => ({
    id: path.split('/').pop() as string,
    exists: data !== undefined,
    get: (f: string) => f.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), data),
    data: () => data,
  });
  const children = (col: string) => Object.keys(store).filter((p) => p.startsWith(`${col}/`) && p.split('/').length === col.split('/').length + 1);
  const makeQuery = (col: string, st: { filters: Array<[string, string, any]>; order?: [string, string]; lim: number }): any => ({
    where: (f: string, op: string, v: any) => makeQuery(col, { ...st, filters: [...st.filters, [f, op, v]] }),
    orderBy: (f: string, dir = 'asc') => makeQuery(col, { ...st, order: [f, dir] }),
    select: () => makeQuery(col, st),
    limit: (n: number) => makeQuery(col, { ...st, lim: n }),
    get: async () => {
      let rows = children(col);
      for (const [f, op, v] of st.filters) {
        rows = rows.filter((p) => {
          const x = store[p][f];
          const xv = x instanceof Date ? x.getTime() : x;
          const vv = v instanceof Date ? v.getTime() : v;
          return op === '>=' ? xv >= vv : op === '==' ? xv === vv : true;
        });
      }
      if (st.order) {
        const [f, dir] = st.order;
        rows.sort((a, b) => (dir === 'desc' ? -1 : 1) * ((store[a][f] ?? 0) - (store[b][f] ?? 0)));
      }
      rows = rows.slice(0, st.lim);
      reads.push(...rows);
      if (!rows.length) reads.push(`${col}?empty`);
      return { docs: rows.map((p) => snap(p, store[p])) };
    },
  });
  const db = {
    collection: (col: string) => makeQuery(col, { filters: [], lim: Infinity }),
    doc: (path: string) => ({ path, get: async () => { reads.push(path); return snap(path, store[path]); } }),
    getAll: async (...args: any[]) => args.slice(0, -1).map((r: any) => { reads.push(r.path); return snap(r.path, store[r.path]); }),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (r: any, data: any) => ops.push(() => sets.push({ path: r.path, data })),
        delete: (r: any) => ops.push(() => deletes.push(r.path)),
        commit: async () => ops.forEach((o) => o()),
      };
    },
  };
  return { db, reads, sets, deletes };
}

/** A school of `n` active students with everything the cron reads. */
function seed(n: number, school = 'Lycée Pétion', prefix = 'u', over: (i: number) => Doc = () => ({})): Record<string, Doc> {
  const s: Record<string, Doc> = {};
  for (let i = 0; i < n; i += 1) {
    const uid = `${prefix}${i}`;
    const o = over(i);
    s[`leaderboards/${WEEK}/entries/${uid}`] = { xp: 100 + i, school, city: 'Delmas', department: 'Ouest', displayName: `Alias ${prefix}${i}`, ...(o.entry ?? {}) };
    s[`users/${uid}`] = { grade: 'NS4', full_name: 'Real Secret Name', email: 'secret@x.y', ...(o.user ?? {}) };
    s[`users/${uid}/gamification/profile`] = { leaderboard: { optedIn: true }, games: { highScores: { mots: 12, calcul: 0 } }, ...(o.profile ?? {}) };
    s[`users/${uid}/streaks/global`] = { currentStreak: 4, lastActivityDate: '2026-12-28' };
    s[`users/${uid}/progress/math-ns4`] = { lastAccessedAt: new Date(NOW - DAY), quizAttempts: { q: { score: 3 } } };
    s[`users/${uid}/progress/phys-ns4`] = { lastAccessedAt: new Date(NOW - 20 * DAY) };
    s[`users/${uid}/myTournaments/tpub`] = { tid: 'tpub', title: 'Coupe Delmas', startsAt: NOW - 2 * DAY };
    s[`users/${uid}/myTournaments/tpriv`] = { tid: 'tpriv', title: 'Entre amis de Jean Secret', startsAt: NOW - 2 * DAY };
    s[`users/${uid}/examResults/bac1`] = { score: 4, pct: 20 };
  }
  s['userTournaments/tpub'] = { visibility: 'public', title: 'Coupe Delmas' };
  s['userTournaments/tpriv'] = { visibility: 'private', title: 'Entre amis de Jean Secret' };
  return s;
}

function res() {
  const r: any = { statusCode: 0, body: null, headers: {} };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
  return r;
}

describe('cron-school-stats handler', () => {
  const OLD = process.env.CRON_SECRET;
  afterAll(() => { process.env.CRON_SECRET = OLD; });

  it('401 without the secret or when none is configured; 405 on other methods', async () => {
    process.env.CRON_SECRET = 's3cret';
    const r = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer nope' } } as any, r);
    expect(r.statusCode).toBe(401);
    delete process.env.CRON_SECRET;
    const r2 = res();
    await handler({ method: 'GET', headers: { authorization: 'Bearer ' } } as any, r2);
    expect(r2.statusCode).toBe(401);
    const r3 = res();
    await handler({ method: 'DELETE', headers: {} } as any, r3);
    expect(r3.statusCode).toBe(405);
  });

  it('runs with the secret and returns counts only', async () => {
    process.env.CRON_SECRET = 's3cret';
    fakeDbHolder.db = fakeDb(seed(6)).db;
    const spy = jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const r = res();
    await handler({ method: 'POST', headers: { 'x-cron-secret': 's3cret' } } as any, r);
    expect(r.statusCode).toBe(200);
    spy.mockRestore();
    expect(r.body).toEqual({ ok: true, weekId: WEEK, active: 6, detailed: 6, capped: false, schools: 1, regions: 1, deleted: 0, listed: 5 });
  });
});

describe('runSchoolStats', () => {
  it('Monday publishes the past week', () => {
    expect(weekIdOf(new Date(Date.UTC(2026, 11, 28, 4, 40) - DAY))).toBe('2026-W52');
    expect(WEEK).toBe('2026-W53');
  });

  it('writes the school aggregate: subjects of the last 7 days, games, Bac prep, public tournaments only', async () => {
    const f = fakeDb(seed(6));
    await runSchoolStats(f.db as any, NOW);
    const doc = f.sets.find((s) => s.path === 'schoolStats/lycee petion')!.data;
    expect(doc).toMatchObject({
      activeThisWeek: 6, byClass: { NS4: 6 }, bacPrep: 6,
      topSubjects: [{ subject: 'MATH', students: 6 }],
      topGames: [{ game: 'mots', players: 6 }],
      popularTournaments: [{ id: 'tpub', title: 'Coupe Delmas', players: 6 }],
      regional: { department: 'Ouest', rank: 1, of: 1, activeInDepartment: 6 },
    });
    expect(doc.topStudents).toHaveLength(5);
    expect(doc.topStudents[0]).toEqual({ tag: memberTag('u5', WEEK), alias: 'Alias u5', xpWeek: 105, records: 0, streak: 4 });
    expect(f.sets.find((s) => s.path === 'regionStats/ouest')!.data.activeThisWeek).toBe(6);
    const text = JSON.stringify(f.sets);
    expect(text).not.toMatch(/Real Secret|secret@|Jean Secret|tpriv|"u\d"|pct|"grade"/);
  });

  it('reads nothing per student in a school under 5', async () => {
    const f = fakeDb({ ...seed(6), ...seed(4, 'Petite École', 'p') });
    const out = await runSchoolStats(f.db as any, NOW);
    expect(out).toMatchObject({ active: 10, detailed: 6, schools: 1 });
    expect(f.reads.some((p) => p.startsWith('users/p'))).toBe(false);
    expect(f.sets.map((s) => s.path)).not.toContain('schoolStats/petite ecole');
    // …but its students count in the department.
    expect(f.sets.find((s) => s.path === 'regionStats/ouest')!.data.activeThisWeek).toBe(10);
  });

  it('hidden, board-off and "not among the best" students are counted but never named', async () => {
    const f = fakeDb(seed(7, 'Lycée Pétion', 'u', (i) => (
      i === 6 ? { entry: { hidden: true } }
        : i === 5 ? { profile: { leaderboard: { optedIn: false } } }
          : i === 4 ? { user: { showInSchoolTop: false } } : {})));
    await runSchoolStats(f.db as any, NOW);
    const doc = f.sets.find((s) => s.path === 'schoolStats/lycee petion')!.data;
    expect(doc.activeThisWeek).toBe(7);
    expect(doc.topSubjects).toEqual([{ subject: 'MATH', students: 7 }]);
    expect(doc.topStudents.map((s: any) => s.alias)).toEqual(['Alias u3', 'Alias u2', 'Alias u1', 'Alias u0']);
  });

  it('counts game records held, from leaderboards/records', async () => {
    const store = seed(5);
    store['leaderboards/records'] = { games: { mots: { uid: 'u0', score: 50, displayName: 'Alias u0' }, calcul: { uid: 'u0', score: 9 }, x: { uid: 'zz' } } };
    const f = fakeDb(store);
    await runSchoolStats(f.db as any, NOW);
    const top = f.sets.find((s) => s.path === 'schoolStats/lycee petion')!.data.topStudents;
    expect(top.find((s: any) => s.alias === 'Alias u0').records).toBe(2);
  });

  it('deletes the documents of schools and regions that fell under the threshold', async () => {
    const store = { ...seed(5), 'schoolStats/old school': { activeThisWeek: 9 }, 'regionStats/nord': { activeThisWeek: 5 } };
    const f = fakeDb(store);
    const out = await runSchoolStats(f.db as any, NOW);
    expect(f.deletes.sort()).toEqual(['regionStats/nord', 'schoolStats/old school']);
    expect(out.deleted).toBe(2);
  });

  it('maps each listed student to the document they are listed in (server only), and drops stale rows', async () => {
    const store = { ...seed(6, 'Lycée Pétion', 'u', (i) => (i === 4 ? { user: { showInSchoolTop: false } } : {})), 'schoolStatsMembers/gone': { statsId: 'old school', weekId: 'x' } };
    const f = fakeDb(store);
    const out = await runSchoolStats(f.db as any, NOW);
    const members = f.sets.filter((s) => s.path.startsWith('schoolStatsMembers/'));
    expect(members.map((m) => m.path).sort()).toEqual(['u0', 'u1', 'u2', 'u3', 'u5'].map((u) => `schoolStatsMembers/${u}`));
    expect(members[0].data).toEqual({ statsId: 'lycee petion', weekId: WEEK, updatedAt: NOW });
    expect(f.deletes).toEqual(['schoolStatsMembers/gone']);
    expect(out).toMatchObject({ deleted: 0, listed: 5 });
  });

  it('a stale streak counts as 0', async () => {
    const store = seed(5);
    store['users/u4/streaks/global'] = { currentStreak: 30, lastActivityDate: '2026-12-01' };
    const f = fakeDb(store);
    await runSchoolStats(f.db as any, NOW);
    const top = f.sets.find((s) => s.path === 'schoolStats/lycee petion')!.data.topStudents;
    expect(top.find((s: any) => s.alias === 'Alias u4').streak).toBe(0);
  });
});
