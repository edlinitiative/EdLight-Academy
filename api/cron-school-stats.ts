/**
 * Nightly: the public per-school activity aggregates of Mon école
 * (shared/schoolStats.ts has the rules; this file only reads and writes).
 *
 * Reads, server-side:
 *  1. the week's board entries `leaderboards/{week}/entries` (who was active,
 *     their weekly XP, school, city, department, alias, avatar, `hidden`).
 *     "The week" is the last COMPLETE ISO week (shared lastCompleteWeek): every
 *     run from Monday to Sunday publishes the same closed week, stamped with
 *     periodStart / periodEnd. (Before R7 it was the ISO week of yesterday, so
 *     a Tuesday run computed a one-day week and deleted most schools.)
 *  2. only for students of schools with ≥ 5 active students (no document can
 *     exist below that, so nothing else is read for them):
 *       users/{uid}                 grade, showInSchoolTop     (field mask)
 *       users/{uid}/gamification/profile  leaderboard, games   (field mask)
 *       users/{uid}/streaks/global  currentStreak, lastActivityDate
 *       users/{uid}/progress        courses touched in the last 7 days (ids only)
 *       users/{uid}/myTournaments   tournaments started in the last 30 days
 *  3. leaderboards/records (who holds which game record), and
 *     userTournaments/{tid} (visibility + title) for tournaments ≥ 5 players.
 *
 * Writes `schoolStats/{id}` and `regionStats/{id}` (public read, no client
 * write). A school (region) that falls under the threshold KEEPS its last
 * good document, labelled with its own week, until a newer good one replaces
 * it; it is deleted only after MISSED_RUNS_MAX consecutive runs under the
 * threshold, or at once when nobody of it was active at all in the week. A
 * kept document is re-checked for privacy on every run: rows of students now
 * hidden from the board, opted out of the school's best, or listed for
 * another school are dropped.
 *
 * Also writes the server-only `schoolStatsMembers/{uid}` { statsId, weekId }
 * for every student listed in a topStudents row, and deletes the rows of
 * students no longer listed: api/school-stats-visibility.ts uses it to remove
 * a student's row from the exact document this run put it in, even when their
 * profile school has changed since.
 *
 * Protected by CRON_SECRET like the other crons. Returns counts only.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb } from './_lib/firebaseAdmin';
import {
  buildSchoolStats, isoWeekId, lastCompleteWeek, memberTag, schoolStatsId, subjectOfCourseId, SCHOOL_STATS_MIN, type StudentFacts,
} from '../shared/schoolStats';

/** Most board entries read per run (bounds the read cost). */
export const ENTRIES_CAP = 5000;
const GETALL_CHUNK = 300;
const CONCURRENCY = 25;
const DAY = 86_400_000;
const TOURNAMENT_WINDOW_DAYS = 30;
/** Consecutive runs under the threshold after which a school's last good document is deleted. */
export const MISSED_RUNS_MAX = 3;
const PER_STUDENT_LIMIT = 20;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

function authorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET || '';
  if (!secret) return false; // refuse to run unprotected
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const headerSecret = (req.headers['x-cron-secret'] as string) || '';
  return (!!bearer && timingSafeEqual(bearer, secret)) || (!!headerSecret && timingSafeEqual(headerSecret, secret));
}

/** ISO-8601 week id ("2026-W52") on the UTC calendar (shared isoWeekId, kept exported for callers). */
export function weekIdOf(date: Date): string {
  return isoWeekId(date);
}

const dayStr = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// The slice of the Admin SDK this job uses, so a test can hand it a fake.
type Snap = { id: string; exists?: boolean; get: (field: string) => unknown; data?: () => Record<string, unknown> | undefined };
export type Query = {
  where: (f: string, op: string, v: unknown) => Query;
  orderBy: (f: string, dir?: 'asc' | 'desc') => Query;
  select: (...f: string[]) => Query;
  limit: (n: number) => Query;
  get: () => Promise<{ docs: Snap[] }>;
};
type Ref = { path: string; get?: () => Promise<Snap> };
export type SchoolStatsDb = {
  collection: (path: string) => Query;
  doc: (path: string) => Ref & { get: () => Promise<Snap> };
  getAll: (...args: unknown[]) => Promise<Snap[]>;
  batch: () => { set: (ref: Ref, data: unknown) => void; delete: (ref: Ref) => void; commit: () => Promise<unknown> };
};

async function getAllChunked(db: SchoolStatsDb, paths: string[], fieldMask: string[]): Promise<Snap[]> {
  const out: Snap[] = [];
  for (let i = 0; i < paths.length; i += GETALL_CHUNK) {
    const refs = paths.slice(i, i + GETALL_CHUNK).map((p) => db.doc(p));
    out.push(...(await db.getAll(...refs, { fieldMask })));
  }
  return out;
}

async function mapLimit<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    for (;;) {
      const i = next; next += 1;
      if (i >= items.length) return;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const toMs = (v: unknown): number => {
  if (typeof v === 'number') return v;
  if (v && typeof (v as { toMillis?: () => number }).toMillis === 'function') return (v as { toMillis: () => number }).toMillis();
  if (v instanceof Date) return v.getTime();
  return 0;
};

export async function runSchoolStats(db: SchoolStatsDb, now: number, { cap = ENTRIES_CAP, min = SCHOOL_STATS_MIN } = {}) {
  const period = lastCompleteWeek(now);
  const { weekId } = period;
  const entriesSnap = await db.collection(`leaderboards/${weekId}/entries`).orderBy('xp', 'desc').limit(cap).get();
  const capped = entriesSnap.docs.length >= cap;

  // 1. Every active student, from the board entry alone.
  const facts = new Map<string, StudentFacts>();
  for (const d of entriesSnap.docs) {
    const xp = Number(d.get('xp')) || 0;
    if (!(xp > 0)) continue;
    facts.set(d.id, {
      uid: d.id,
      school: str(d.get('school')),
      city: str(d.get('city')),
      department: str(d.get('department')),
      alias: str(d.get('displayName')),
      avatar: str(d.get('avatar')),
      hidden: d.get('hidden') === true,
      xpWeek: xp,
    });
  }

  // 2. Only schools that can get a document need the per-student details.
  const perSchool = new Map<string, string[]>();
  for (const f of facts.values()) {
    const k = schoolStatsId(f.school);
    if (!k) continue;
    perSchool.set(k, [...(perSchool.get(k) ?? []), f.uid]);
  }
  const detailed = [...perSchool.values()].filter((u) => u.length >= min).flat();

  if (detailed.length) {
    const [users, profiles, streaks, allTime] = await Promise.all([
      getAllChunked(db, detailed.map((u) => `users/${u}`), ['grade', 'showInSchoolTop']),
      getAllChunked(db, detailed.map((u) => `users/${u}/gamification/profile`), ['leaderboard', 'games']),
      getAllChunked(db, detailed.map((u) => `users/${u}/streaks/global`), ['currentStreak', 'lastActivityDate']),
      // The week's entry carries `hidden` as it was then; a student hidden
      // since is only visible on the all-time entry.
      getAllChunked(db, detailed.map((u) => `leaderboards/all-time/entries/${u}`), ['hidden']),
    ]);
    const staleBefore = dayStr(now - 2 * DAY);
    detailed.forEach((uid, i) => {
      const f = facts.get(uid) as StudentFacts;
      const u = users[i]; const p = profiles[i]; const s = streaks[i]; const a = allTime[i];
      if (a && a.exists !== false && a.get('hidden') === true) f.hidden = true;
      if (u && u.exists !== false) {
        f.grade = str(u.get('grade'));
        f.showInSchoolTop = u.get('showInSchoolTop') !== false;
      }
      if (p && p.exists !== false) {
        const lb = (p.get('leaderboard') ?? {}) as { optedIn?: unknown; displayName?: unknown };
        if (lb.optedIn === false) f.hidden = true;
        if (!f.alias) f.alias = str(lb.displayName);
        const hs = ((p.get('games') ?? {}) as { highScores?: Record<string, unknown> }).highScores ?? {};
        f.games = Object.keys(hs).filter((g) => Number(hs[g]) > 0 && /^[A-Za-z0-9_-]{1,64}$/.test(g));
      }
      if (s && s.exists !== false) {
        const last = String(s.get('lastActivityDate') ?? '');
        f.streak = last && last >= staleBefore ? Math.max(0, Number(s.get('currentStreak')) || 0) : 0;
      }
    });

    // Subjects: courses opened since the week began (the students are the week's actives).
    const since = new Date(period.startMs);
    const tourSince = now - TOURNAMENT_WINDOW_DAYS * DAY;
    await mapLimit(detailed, CONCURRENCY, async (uid) => {
      const f = facts.get(uid) as StudentFacts;
      const [prog, mine] = await Promise.all([
        db.collection(`users/${uid}/progress`).where('lastAccessedAt', '>=', since).select().limit(PER_STUDENT_LIMIT).get().catch(() => ({ docs: [] as Snap[] })),
        db.collection(`users/${uid}/myTournaments`).where('startsAt', '>=', tourSince).select('tid', 'title').limit(PER_STUDENT_LIMIT).get().catch(() => ({ docs: [] as Snap[] })),
      ]);
      f.subjects = [...new Set(prog.docs.map((d) => subjectOfCourseId(d.id)).filter(Boolean) as string[])];
      f.tournaments = mine.docs.map((d) => ({ id: String(d.get('tid') ?? d.id), title: String(d.get('title') ?? '') })).filter((t) => t.id);
    });

    // Records held (positive, already public on the records board).
    const rec = await db.doc('leaderboards/records').get();
    const games = (rec.exists !== false ? (rec.get('games') ?? {}) : {}) as Record<string, { uid?: unknown }>;
    const held = new Map<string, number>();
    for (const g of Object.values(games)) if (g && typeof g.uid === 'string') held.set(g.uid, (held.get(g.uid) ?? 0) + 1);
    for (const uid of detailed) (facts.get(uid) as StudentFacts).records = held.get(uid) ?? 0;

    // Tournaments: only public ones may be named, only ones ≥ min players are looked up.
    const tCount = new Map<string, number>();
    for (const uid of detailed) for (const t of facts.get(uid)?.tournaments ?? []) tCount.set(t.id, (tCount.get(t.id) ?? 0) + 1);
    const tids = [...tCount.entries()].filter(([, n]) => n >= min).map(([id]) => id).filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id));
    const tSnaps = tids.length ? await getAllChunked(db, tids.map((id) => `userTournaments/${id}`), ['visibility', 'title']) : [];
    const publicTitle = new Map<string, string>();
    tSnaps.forEach((s, i) => {
      if (s && s.exists !== false && s.get('visibility') === 'public') publicTitle.set(tids[i], String(s.get('title') ?? '').slice(0, 60));
    });
    for (const uid of detailed) {
      const f = facts.get(uid) as StudentFacts;
      f.tournaments = (f.tournaments ?? []).filter((t) => publicTitle.has(t.id)).map((t) => ({ id: t.id, title: publicTitle.get(t.id) || t.title }));
    }
  }

  // 3. Aggregate (all the privacy rules live in buildSchoolStats) and write.
  const { schools, regions } = buildSchoolStats([...facts.values()], { weekId, now, min, period });
  const [oldSchools, oldRegions, oldMembers] = await Promise.all([
    db.collection('schoolStats').limit(10_000).get(),
    db.collection('regionStats').limit(1_000).get(),
    db.collection('schoolStatsMembers').select('statsId').limit(50_000).get(),
  ]);
  // Who is listed where (server-only map, never published).
  const uidByTag = new Map<string, string>();
  for (const uid of facts.keys()) uidByTag.set(memberTag(uid, weekId), uid);
  const members = new Map<string, string>();
  for (const [id, doc] of Object.entries(schools)) {
    for (const t of doc.topStudents ?? []) {
      const uid = uidByTag.get(t.tag);
      if (uid) members.set(uid, id);
    }
  }
  // Schools / departments with at least one active student this week (under k or not).
  const activeSchools = new Set<string>();
  const activeDepts = new Set<string>();
  for (const f of facts.values()) {
    const k = schoolStatsId(f.school); if (k) activeSchools.add(k);
    const d = schoolStatsId(f.department); if (d) activeDepts.add(d);
  }
  const ops: Array<{ kind: 'set' | 'delete'; path: string; data?: unknown }> = [];
  for (const [id, doc] of Object.entries(schools)) ops.push({ kind: 'set', path: `schoolStats/${id}`, data: doc });
  for (const [id, doc] of Object.entries(regions)) ops.push({ kind: 'set', path: `regionStats/${id}`, data: doc });

  // A document that did not qualify this run: kept (missedRuns + 1) or deleted.
  const keepOrDrop = (d: Snap, active: boolean): Record<string, unknown> | null => {
    const data = d.data?.() ?? {};
    const missed = (Number(data.missedRuns) || 0) + 1;
    if (!active || missed >= MISSED_RUNS_MAX || typeof data.weekId !== 'string') return null;
    return { ...data, missedRuns: missed };
  };
  const kept = new Map<string, Record<string, unknown>>();
  for (const d of oldSchools.docs) {
    if (schools[d.id]) continue;
    const k = keepOrDrop(d, activeSchools.has(d.id));
    if (k) kept.set(d.id, k); else ops.push({ kind: 'delete', path: `schoolStats/${d.id}` });
  }
  for (const d of oldRegions.docs) {
    if (regions[d.id]) continue;
    const k = keepOrDrop(d, activeDepts.has(d.id));
    if (k) ops.push({ kind: 'set', path: `regionStats/${d.id}`, data: k }); else ops.push({ kind: 'delete', path: `regionStats/${d.id}` });
  }

  // Privacy re-check of the kept school documents' rows: the students the
  // members map lists there, by their CURRENT switches. A row stays only when
  // its student is still on the board, still allows the school's best, and is
  // not listed by a fresh document of this run.
  const keptMembers = new Map<string, string>(); // uid → kept statsId
  for (const m of oldMembers.docs) {
    const sid = m.get('statsId');
    if (typeof sid === 'string' && kept.has(sid) && !members.has(m.id)) keptMembers.set(m.id, sid);
  }
  if (kept.size) {
    const uids = [...keptMembers.keys()];
    const [users, profiles, entries] = uids.length ? await Promise.all([
      getAllChunked(db, uids.map((u) => `users/${u}`), ['showInSchoolTop']),
      getAllChunked(db, uids.map((u) => `users/${u}/gamification/profile`), ['leaderboard']),
      getAllChunked(db, uids.map((u) => `leaderboards/all-time/entries/${u}`), ['hidden']),
    ]) : [[], [], []];
    const allowed = new Set<string>();
    uids.forEach((uid, i) => {
      const u = users[i]; const p = profiles[i]; const e = entries[i];
      const optedOut = (u && u.exists !== false && u.get('showInSchoolTop') === false)
        || (p && p.exists !== false && ((p.get('leaderboard') ?? {}) as { optedIn?: unknown }).optedIn === false)
        || (e && e.exists !== false && e.get('hidden') === true);
      // Fail closed: a kept row survives only while the account and its board
      // entry still exist (a deleted account is never republished).
      const present = u?.exists === true && e?.exists === true;
      if (present && !optedOut) allowed.add(uid);
    });
    for (const [id, data] of kept) {
      const wk = String(data.weekId);
      const okTags = new Set([...keptMembers.entries()].filter(([uid, sid]) => sid === id && allowed.has(uid)).map(([uid]) => memberTag(uid, wk)));
      const top = Array.isArray(data.topStudents) ? (data.topStudents as Array<{ tag?: string }>).filter((t) => !!t?.tag && okTags.has(t.tag)) : [];
      const next: Record<string, unknown> = { ...data };
      if (top.length) next.topStudents = top; else delete next.topStudents;
      ops.push({ kind: 'set', path: `schoolStats/${id}`, data: next });
    }
    for (const [uid, sid] of keptMembers) if (allowed.has(uid)) members.set(uid, sid);
  }
  const deleted = ops.filter((o) => o.kind === 'delete').length;
  const newMembers = new Set(Object.keys(schools));
  for (const [uid, statsId] of members) {
    // Rows of kept documents keep their original row (same statsId / week): only fresh listings are (re)written.
    if (newMembers.has(statsId)) ops.push({ kind: 'set', path: `schoolStatsMembers/${uid}`, data: { statsId, weekId, updatedAt: now } });
  }
  for (const d of oldMembers.docs) if (!members.has(d.id)) ops.push({ kind: 'delete', path: `schoolStatsMembers/${d.id}` });
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    for (const op of ops.slice(i, i + 400)) {
      if (op.kind === 'set') b.set(db.doc(op.path), op.data); else b.delete(db.doc(op.path));
    }
    await b.commit();
  }

  return {
    weekId,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    active: facts.size,
    detailed: detailed.length,
    capped,
    schools: Object.keys(schools).length,
    regions: Object.keys(regions).length,
    deleted,
    kept: kept.size,
    listed: members.size,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  if (!authorized(req)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  try {
    const counts = await runSchoolStats(getDb() as unknown as SchoolStatsDb, Date.now());
    res.status(200).json({ ok: true, ...counts });
  } catch (err) {
    console.error('[cron-school-stats] error:', err);
    res.status(500).json({ error: 'school_stats_failed' });
  }
}
