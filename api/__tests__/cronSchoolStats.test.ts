/**
 * api/cron-school-stats: auth, which documents it reads (nothing per student
 * below the k threshold), what it writes (aggregates only), the opt-outs, the
 * public-tournament filter and the stale-document clean-up. Firestore is an
 * in-memory fake; getDb() is mocked so nothing reaches a real project.
 */
const fakeDbHolder: { db: any } = { db: null };
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => fakeDbHolder.db }));

import handler, { MISSED_RUNS_MAX, runSchoolStats, weekIdOf } from '../cron-school-stats';
import { lastCompleteWeek, memberTag } from '../../shared/schoolStats';

const NOW = Date.UTC(2026, 11, 29, 4, 40); // Tuesday
const DAY = 86_400_000;
const WEEK = lastCompleteWeek(NOW).weekId; // 2026-W52 (Dec 21–27)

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
    expect(r.body).toEqual({ ok: true, weekId: WEEK, periodStart: '2026-12-21', periodEnd: '2026-12-27', active: 6, detailed: 6, capped: false, schools: 1, regions: 1, deleted: 0, kept: 0, listed: 5 });
  });
});

describe('runSchoolStats', () => {
  it('every run of a week publishes the same closed week (no one-day Tuesday week)', () => {
    expect(weekIdOf(new Date(Date.UTC(2026, 11, 28)))).toBe('2026-W53');
    const mon = lastCompleteWeek(Date.UTC(2026, 11, 28, 4, 40));
    const tue = lastCompleteWeek(NOW);
    const sun = lastCompleteWeek(Date.UTC(2027, 0, 3, 23, 59));
    for (const p of [mon, tue, sun]) expect(p).toMatchObject({ weekId: '2026-W52', periodStart: '2026-12-21', periodEnd: '2026-12-27' });
    expect(lastCompleteWeek(Date.UTC(2027, 0, 4, 4, 40))).toMatchObject({ weekId: '2026-W53', periodStart: '2026-12-28', periodEnd: '2027-01-03' });
    // Year boundary: the ISO week 1 of 2026 starts on Monday 29 Dec 2025.
    expect(lastCompleteWeek(Date.UTC(2026, 0, 6))).toMatchObject({ weekId: '2026-W01', periodStart: '2025-12-29', periodEnd: '2026-01-04' });
  });

  it('stamps the period on every document, and byClass never adds up to more than the actives', async () => {
    const f = fakeDb(seed(8, 'Lycée Pétion', 'u', (i) => ({ user: { grade: i < 5 ? 'NS4' : i < 7 ? 'NS3' : null } })));
    await runSchoolStats(f.db as any, NOW);
    const doc = f.sets.find((s) => s.path === 'schoolStats/lycee petion')!.data;
    expect(doc).toMatchObject({ weekId: '2026-W52', periodStart: '2026-12-21', periodEnd: '2026-12-27' });
    expect(f.sets.find((s) => s.path === 'regionStats/ouest')!.data).toMatchObject({ periodStart: '2026-12-21', periodEnd: '2026-12-27' });
    const sum = Object.values(doc.byClass ?? {}).reduce((a: number, b: any) => a + Number(b), 0);
    expect(sum).toBeLessThanOrEqual(doc.activeThisWeek);
  });

  it('writes the school aggregate: subjects of the week, games, Bac prep, public tournaments only', async () => {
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

  it('deletes at once the documents of schools and regions nobody of which was active in the week', async () => {
    const store = { ...seed(5), 'schoolStats/old school': { weekId: '2026-W51', activeThisWeek: 9 }, 'regionStats/nord': { weekId: '2026-W51', activeThisWeek: 5 } };
    const f = fakeDb(store);
    const out = await runSchoolStats(f.db as any, NOW);
    expect(f.deletes.sort()).toEqual(['regionStats/nord', 'schoolStats/old school']);
    expect(out.deleted).toBe(2);
  });

  it('keeps a school\'s last good document when its week dips under 5, and deletes it after MISSED_RUNS_MAX runs', async () => {
    const lastGood = { v: 1, key: 'petite ecole', label: 'Petite École', weekId: '2026-W51', periodStart: '2026-12-14', periodEnd: '2026-12-20', activeThisWeek: 6,
      topStudents: [{ tag: memberTag('p0', '2026-W51'), alias: 'Alias p0', xpWeek: 90, records: 0, streak: 0 }] };
    const store: Record<string, any> = { ...seed(5), ...seed(3, 'Petite École', 'p'), 'schoolStats/petite ecole': lastGood,
      'schoolStatsMembers/p0': { statsId: 'petite ecole', weekId: '2026-W51' } };
    store['leaderboards/all-time/entries/p0'] = { hidden: false };
    let f = fakeDb(store);
    let out = await runSchoolStats(f.db as any, NOW);
    const kept = f.sets.find((s) => s.path === 'schoolStats/petite ecole')!.data;
    expect(kept).toEqual({ ...lastGood, missedRuns: 1 });
    expect(f.deletes).not.toContain('schoolStats/petite ecole');
    expect(f.deletes).not.toContain('schoolStatsMembers/p0');
    expect(out).toMatchObject({ kept: 1, deleted: 0 });
    // Second dip: still kept. Third: deleted.
    store['schoolStats/petite ecole'] = { ...lastGood, missedRuns: 1 };
    f = fakeDb(store); await runSchoolStats(f.db as any, NOW);
    expect(f.sets.find((s) => s.path === 'schoolStats/petite ecole')!.data.missedRuns).toBe(2);
    store['schoolStats/petite ecole'] = { ...lastGood, missedRuns: MISSED_RUNS_MAX - 1 };
    f = fakeDb(store); out = await runSchoolStats(f.db as any, NOW);
    expect(f.deletes).toEqual(expect.arrayContaining(['schoolStats/petite ecole', 'schoolStatsMembers/p0']));
    // A newer good week replaces it and resets the count.
    store['schoolStats/petite ecole'] = { ...lastGood, missedRuns: 2 };
    f = fakeDb({ ...store, ...seed(6, 'Petite École', 'p') });
    await runSchoolStats(f.db as any, NOW);
    const fresh = f.sets.find((s) => s.path === 'schoolStats/petite ecole')!.data;
    expect(fresh).toMatchObject({ weekId: WEEK, activeThisWeek: 6 });
    expect(fresh.missedRuns).toBeUndefined();
  });

  it('a kept document never republishes a deleted account (fail closed)', async () => {
    const tag = (u: string) => memberTag(u, '2026-W51');
    const lastGood = { v: 1, key: 'petite ecole', label: 'Petite École', weekId: '2026-W51', activeThisWeek: 6,
      topStudents: ['p0', 'p1'].map((u) => ({ tag: tag(u), alias: `Alias ${u}`, xpWeek: 50, records: 0, streak: 0 })) };
    const store: Record<string, any> = { ...seed(5), ...seed(4, 'Petite École', 'p'), 'schoolStats/petite ecole': lastGood };
    for (const u of ['p0', 'p1']) store[`schoolStatsMembers/${u}`] = { statsId: 'petite ecole', weekId: '2026-W51' };
    store['leaderboards/all-time/entries/p1'] = { hidden: false };
    delete store['users/p0'];
    const f = fakeDb(store);
    await runSchoolStats(f.db as any, NOW);
    const kept = f.sets.find((s) => s.path === 'schoolStats/petite ecole')!.data;
    expect(kept.topStudents.map((t: any) => t.alias)).toEqual(['Alias p1']);
  });

  it('a kept document drops the rows of students who have since hidden themselves', async () => {
    const tag = (u: string) => memberTag(u, '2026-W51');
    const lastGood = { v: 1, key: 'petite ecole', label: 'Petite École', weekId: '2026-W51', activeThisWeek: 6,
      topStudents: ['p0', 'p1', 'p2', 'p3'].map((u) => ({ tag: tag(u), alias: `Alias ${u}`, xpWeek: 50, records: 0, streak: 0 })) };
    const store: Record<string, any> = { ...seed(5), ...seed(4, 'Petite École', 'p'), 'schoolStats/petite ecole': lastGood };
    for (const u of ['p0', 'p1', 'p2', 'p3']) store[`schoolStatsMembers/${u}`] = { statsId: 'petite ecole', weekId: '2026-W51' };
    for (const u of ['p1', 'p2', 'p3']) store[`leaderboards/all-time/entries/${u}`] = { hidden: false };
    store['leaderboards/all-time/entries/p0'] = { hidden: true };
    store['users/p1'] = { ...store['users/p1'], showInSchoolTop: false };
    store['users/p2/gamification/profile'] = { leaderboard: { optedIn: false } };
    const f = fakeDb(store);
    await runSchoolStats(f.db as any, NOW);
    const kept = f.sets.find((s) => s.path === 'schoolStats/petite ecole')!.data;
    expect(kept.topStudents.map((t: any) => t.alias)).toEqual(['Alias p3']);
    expect(f.deletes).toEqual(expect.arrayContaining(['schoolStatsMembers/p0', 'schoolStatsMembers/p1', 'schoolStatsMembers/p2']));
    expect(f.deletes).not.toContain('schoolStatsMembers/p3');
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
