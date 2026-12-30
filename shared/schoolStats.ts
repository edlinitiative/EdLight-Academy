/**
 * schoolStats: the public per-school (and per-department) aggregates behind
 * Mon école ("Ce qu'on étudie", "Les jeux de l'école", "Par classe",
 * "Préparent le Bac", "Tournois populaires", "Les meilleurs de l'école",
 * "Dans la région"). Pure and framework-free: api/cron-school-stats.ts feeds
 * it the facts it read server-side, the app reads the documents it returns.
 *
 *   schoolStats/{schoolStatsId(school)}   SchoolStatsDoc
 *   regionStats/{schoolStatsId(dept)}     RegionStatsDoc
 *
 * Privacy rules (owner-approved, 2026-12-29), enforced HERE so no caller can
 * forget one:
 *  - k-anonymity: every count / breakdown is published only when at least
 *    `min` (5) distinct students contribute to it; below that it is OMITTED,
 *    never rounded or shown as "<5". A school with fewer than 5 active
 *    students gets no document at all.
 *  - Only positive activity: XP, records held, streak days, lessons/subjects
 *    studied, games played, tournaments joined. Never an exam mark, a level,
 *    a weak subject, a quiz score.
 *  - Names: public alias + chosen avatar only, never a real name, never a uid.
 *    The viewer recognises their own row by `tag` (memberTag), a one-way
 *    per-week hash of their uid.
 *  - Opt-out: a student hidden from the classement (`hidden`, or board
 *    switch off) or who turned off "Apparaître parmi les meilleurs de mon
 *    école" (`showInSchoolTop === false`) never appears by alias. They still
 *    count, anonymously, in the totals.
 *  - No per-student timeline: one snapshot per school, overwritten nightly.
 *
 * The period (R7): every document covers ONE closed ISO week, Monday to
 * Sunday (UTC), the last complete one when the cron runs — `periodStart` /
 * `periodEnd` say which, and the app labels the block with it ("Semaine du 21
 * au 27 déc."). A week that is still running is never published, so a
 * Tuesday run can no longer publish a one-day "week".
 */
import { normalizeName } from './leaderboardAgg';

export const SCHOOL_STATS_MIN = 5;
export const TOP_STUDENTS_MAX = 5;
const LIST_MAX = 6;
export const SCHOOL_STATS_VERSION = 1;

/** The classes the app knows (users/{uid}.grade), in display order. */
export const CLASS_ORDER = ['7e', '8e', '9e', 'NS1', 'NS2', 'NS3', 'NS4'] as const;
/** The class that sits the Bac this year. */
export const BAC_CLASS = 'NS4';

/**
 * The document id of a school (or a department): the collectives' grouping
 * key (normalizeName: accents folded, punctuation to spaces, lowercase), with
 * the one character a Firestore id cannot hold replaced. App and cron both use
 * this, so they always agree on the path.
 */
export function schoolStatsId(raw: string | null | undefined): string {
  return normalizeName(String(raw ?? '')).replace(/\//g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}

/** FNV-1a, 32-bit, hex. Not a secret: only a stable, non-reversible-at-a-glance row tag. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The tag a top-student row carries so its owner can recognise it (and offer "Me masquer"). */
export function memberTag(uid: string, weekId: string): string {
  return fnv1a(`${weekId}:${uid}`) + fnv1a(`${uid}:${weekId}:sst`);
}

/** Everything the cron knows about one student who was active in the week. */
export interface StudentFacts {
  uid: string;
  /** The school as the student picked it (profile.leaderboard.school). */
  school: string | null;
  /** Where the student lives (board entry / profile). */
  city?: string | null;
  department?: string | null;
  /** Public alias (board displayName); null when none. */
  alias?: string | null;
  /** Chosen avatar wire string; absent → seeded face in the app. */
  avatar?: string | null;
  /** Hidden from the classement (entry.hidden, or board switch off). */
  hidden?: boolean;
  /** users/{uid}.showInSchoolTop — false = never listed among the school's best. */
  showInSchoolTop?: boolean;
  /** XP earned in the week (board entry). */
  xpWeek: number;
  /** users/{uid}.grade: '7e' … 'NS4'. */
  grade?: string | null;
  /** Subject codes (MATH, PHYS, …) of the courses studied in the window. */
  subjects?: string[];
  /** Game ids the student has played (a high score > 0). */
  games?: string[];
  /** Current streak, in days. */
  streak?: number;
  /** Community game records the student holds. */
  records?: number;
  /** Public tournaments joined in the window. */
  tournaments?: Array<{ id: string; title: string }>;
}

export interface TopStudent { tag: string; alias: string; avatar?: string; xpWeek: number; records: number; streak: number }

export interface SchoolStatsDoc {
  v: number;
  key: string;
  label: string;
  weekId: string;
  /** First and last day (UTC, YYYY-MM-DD) of the closed week the numbers cover. Absent on pre-R7 documents. */
  periodStart?: string;
  periodEnd?: string;
  /** Consecutive runs since this document last qualified (kept, labelled with its own week, until MISSED_RUNS_MAX). */
  missedRuns?: number;
  updatedAt: number;
  minN: number;
  /** Students active in the period (every other count is a part of these). */
  activeThisWeek: number;
  /** XP the school's students earned in the period (the sum over ≥ min students). */
  xpWeek?: number;
  byClass?: Record<string, number>;
  bacPrep?: number;
  topSubjects?: Array<{ subject: string; students: number }>;
  topGames?: Array<{ game: string; players: number }>;
  popularTournaments?: Array<{ id: string; title: string; players: number }>;
  regional?: { department: string; departmentId: string; rank: number; of: number; activeInDepartment?: number };
  topStudents?: TopStudent[];
}

export interface RegionStatsDoc {
  v: number;
  key: string;
  label: string;
  weekId: string;
  periodStart?: string;
  periodEnd?: string;
  missedRuns?: number;
  updatedAt: number;
  minN: number;
  activeThisWeek: number;
  /** Schools of the department with ≥ min active students, by weekly XP. */
  schools: Array<{ key: string; label: string; active: number; xpWeek: number }>;
}

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** ISO-8601 week id ("2026-W52") of a date, on the UTC calendar (the same algorithm as award.ts). */
export function isoWeekId(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export type StatsPeriod = { weekId: string; periodStart: string; periodEnd: string; startMs: number; endMs: number };

/**
 * The last COMPLETE ISO week at `now` (UTC): Monday 00:00 to the following
 * Monday 00:00 (endMs, exclusive). Every run from Monday to Sunday of one week
 * publishes the same, closed, previous week.
 */
export function lastCompleteWeek(now: number): StatsPeriod {
  const midnight = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const dow = (new Date(midnight).getUTCDay() + 6) % 7; // Monday = 0
  const endMs = midnight - dow * DAY_MS; // this week's Monday
  const startMs = endMs - 7 * DAY_MS;
  return { weekId: isoWeekId(new Date(startMs)), periodStart: isoDay(startMs), periodEnd: isoDay(endMs - DAY_MS), startMs, endMs };
}

/** "2026-W52" → its Monday and Sunday (YYYY-MM-DD), for documents written before periodStart existed. */
export function weekPeriodOf(weekId: string | null | undefined): { periodStart: string; periodEnd: string } | null {
  const m = String(weekId ?? '').match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]); const week = Number(m[2]);
  if (week < 1 || week > 53) return null;
  const jan4 = Date.UTC(year, 0, 4);
  const monday1 = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY_MS;
  const start = monday1 + (week - 1) * 7 * DAY_MS;
  return { periodStart: isoDay(start), periodEnd: isoDay(start + 6 * DAY_MS) };
}

const posInt = (n: unknown) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : 0);
const aliasOk = (a: unknown) => typeof a === 'string' && /\p{L}/u.test(a) && a.trim().length <= 40;
const avatarOk = (a: unknown) => typeof a === 'string' && /^1[0-9a-z]{16}$/.test(a);

/** Most common original spelling (ties: first seen). */
function topLabel(counts: Map<string, number>, fallback: string): string {
  let label = fallback;
  let best = -1;
  for (const [name, c] of counts) if (c > best) { best = c; label = name; }
  return label;
}

/** Count distinct students per key and keep only the keys ≥ min, desc. */
function gatedCounts(sets: Map<string, Set<string>>, min: number, max = LIST_MAX): Array<[string, number]> {
  return [...sets.entries()]
    .map(([k, s]) => [k, s.size] as [string, number])
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max);
}

function add(map: Map<string, Set<string>>, key: string, uid: string) {
  if (!key) return;
  const s = map.get(key) ?? new Set<string>();
  s.add(uid);
  map.set(key, s);
}

export function buildSchoolStats(
  students: StudentFacts[],
  { weekId, now, min = SCHOOL_STATS_MIN, period }: { weekId: string; now: number; min?: number; period?: { periodStart: string; periodEnd: string } },
): { schools: Record<string, SchoolStatsDoc>; regions: Record<string, RegionStatsDoc> } {
  // One row per uid, the last one wins (a uid can only be in one school).
  const byUid = new Map<string, StudentFacts>();
  for (const s of students || []) if (s && s.uid) byUid.set(s.uid, s);

  type Group = { label: Map<string, number>; members: StudentFacts[] };
  const groups = new Map<string, Group>();
  for (const s of byUid.values()) {
    const key = schoolStatsId(s.school);
    if (!key) continue;
    const g: Group = groups.get(key) ?? { label: new Map(), members: [] };
    const raw = String(s.school).trim();
    g.label.set(raw, (g.label.get(raw) ?? 0) + 1);
    g.members.push(s);
    groups.set(key, g);
  }

  const schools: Record<string, SchoolStatsDoc> = {};
  // Department of each qualified school = where most of its students live.
  const schoolDept = new Map<string, { id: string; label: string; xp: number; active: number }>();

  for (const [key, g] of groups) {
    const members = g.members;
    if (members.length < min) continue; // no document under k
    const byClass = new Map<string, Set<string>>();
    const subjects = new Map<string, Set<string>>();
    const games = new Map<string, Set<string>>();
    const tours = new Map<string, Set<string>>();
    const tourTitle = new Map<string, string>();
    const depts = new Map<string, Set<string>>();
    const deptLabel = new Map<string, Map<string, number>>();
    let xp = 0;
    for (const m of members) {
      xp += posInt(m.xpWeek);
      const grade = String(m.grade ?? '');
      if ((CLASS_ORDER as readonly string[]).includes(grade)) add(byClass, grade, m.uid);
      for (const sub of new Set(m.subjects ?? [])) add(subjects, String(sub).toUpperCase(), m.uid);
      for (const game of new Set(m.games ?? [])) add(games, String(game), m.uid);
      for (const t of m.tournaments ?? []) {
        if (!t?.id) continue;
        add(tours, t.id, m.uid);
        if (t.title && !tourTitle.has(t.id)) tourTitle.set(t.id, String(t.title).slice(0, 60));
      }
      const d = schoolStatsId(m.department);
      if (d) {
        add(depts, d, m.uid);
        const lm = deptLabel.get(d) ?? new Map<string, number>();
        const raw = String(m.department).trim();
        lm.set(raw, (lm.get(raw) ?? 0) + 1);
        deptLabel.set(d, lm);
      }
    }

    const doc: SchoolStatsDoc = {
      v: SCHOOL_STATS_VERSION,
      key,
      label: topLabel(g.label, key),
      weekId,
      ...(period ? { periodStart: period.periodStart, periodEnd: period.periodEnd } : {}),
      updatedAt: now,
      minN: min,
      activeThisWeek: members.length,
      xpWeek: xp,
    };

    const classes = gatedCounts(byClass, min, CLASS_ORDER.length);
    if (classes.length) {
      doc.byClass = {};
      for (const c of CLASS_ORDER) {
        const hit = classes.find(([k]) => k === c);
        if (hit) doc.byClass[c] = hit[1];
      }
    }
    const bac = byClass.get(BAC_CLASS)?.size ?? 0;
    if (bac >= min) doc.bacPrep = bac;

    const subs = gatedCounts(subjects, min);
    if (subs.length) doc.topSubjects = subs.map(([subject, students]) => ({ subject, students }));
    const gm = gatedCounts(games, min);
    if (gm.length) doc.topGames = gm.map(([game, players]) => ({ game, players }));
    const tr = gatedCounts(tours, min, 3).filter(([id]) => tourTitle.has(id));
    if (tr.length) doc.popularTournaments = tr.map(([id, players]) => ({ id, title: tourTitle.get(id) as string, players }));

    // The school's best: listed by alias only when the student allows it.
    const listed = members
      .filter((m) => !m.hidden && m.showInSchoolTop !== false && aliasOk(m.alias) && posInt(m.xpWeek) > 0)
      .sort((a, b) => posInt(b.xpWeek) - posInt(a.xpWeek) || posInt(b.records) - posInt(a.records) || String(a.alias).localeCompare(String(b.alias)))
      .slice(0, TOP_STUDENTS_MAX);
    if (listed.length) {
      doc.topStudents = listed.map((m) => ({
        tag: memberTag(m.uid, weekId),
        alias: String(m.alias).trim(),
        ...(avatarOk(m.avatar) ? { avatar: String(m.avatar) } : {}),
        xpWeek: posInt(m.xpWeek),
        records: posInt(m.records),
        streak: posInt(m.streak),
      }));
    }

    const topDept = [...depts.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0];
    if (topDept) {
      schoolDept.set(key, { id: topDept[0], label: topLabel(deptLabel.get(topDept[0]) ?? new Map(), topDept[0]), xp, active: members.length });
    }
    schools[key] = doc;
  }

  // Regions: every active student of the department counts (any school, or none).
  const deptActive = new Map<string, Set<string>>();
  const deptNames = new Map<string, Map<string, number>>();
  for (const s of byUid.values()) {
    const d = schoolStatsId(s.department);
    if (!d) continue;
    add(deptActive, d, s.uid);
    const lm = deptNames.get(d) ?? new Map<string, number>();
    const raw = String(s.department).trim();
    lm.set(raw, (lm.get(raw) ?? 0) + 1);
    deptNames.set(d, lm);
  }

  const regions: Record<string, RegionStatsDoc> = {};
  for (const [d, set] of deptActive) {
    if (set.size < min) continue;
    const ranked = [...schoolDept.entries()]
      .filter(([, v]) => v.id === d)
      .map(([k, v]) => ({ key: k, label: schools[k].label, active: v.active, xpWeek: v.xp }))
      .sort((a, b) => b.xpWeek - a.xpWeek || b.active - a.active || a.label.localeCompare(b.label));
    regions[d] = {
      v: SCHOOL_STATS_VERSION,
      key: d,
      label: topLabel(deptNames.get(d) ?? new Map(), d),
      weekId,
      ...(period ? { periodStart: period.periodStart, periodEnd: period.periodEnd } : {}),
      updatedAt: now,
      minN: min,
      activeThisWeek: set.size,
      schools: ranked.slice(0, 20),
    };
    ranked.forEach((r, i) => {
      schools[r.key].regional = {
        department: regions[d].label,
        departmentId: d,
        rank: i + 1,
        of: ranked.length,
        activeInDepartment: set.size,
      };
    });
  }
  // A qualified school in a department under k: rank only, no department count.
  for (const [k, v] of schoolDept) {
    if (schools[k].regional) continue;
    const peers = [...schoolDept.entries()].filter(([, x]) => x.id === v.id)
      .sort((a, b) => b[1].xp - a[1].xp || b[1].active - a[1].active);
    schools[k].regional = { department: v.label, departmentId: v.id, rank: peers.findIndex(([kk]) => kk === k) + 1, of: peers.length };
  }

  return { schools, regions };
}

/** Course id ("math-ns4", "chem-ns1") → subject code ("MATH", "CHEM"), or null. */
export function subjectOfCourseId(courseId: string | null | undefined): string | null {
  const m = String(courseId ?? '').trim().toLowerCase().match(/^([a-z]+)[-_]/);
  if (!m) return null;
  const MAP: Record<string, string> = {
    math: 'MATH', maths: 'MATH', phys: 'PHYS', physique: 'PHYS', chem: 'CHEM', chim: 'CHEM', chimie: 'CHEM',
    econ: 'ECON', hist: 'HIST', svt: 'SVT', bio: 'SVT', fr: 'FR', fra: 'FR', en: 'EN', ang: 'EN', eng: 'EN',
  };
  return MAP[m[1]] ?? null;
}
