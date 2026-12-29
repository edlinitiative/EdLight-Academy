/**
 * Mon école page: the pure view model (Ted, 2026-12-28).
 *
 * Inputs are only what the app already reads from the weekly board: this
 * week's school collectives (members, team rank, XP, top members) and the
 * public weekly entries of the school's top few students, this week and last
 * week. Nothing is estimated except the shared goal, which is derived from
 * last week's school total (same entries, same aggregation as the board) and
 * says so in code.
 *
 * Below SCHOOL_PAGE_MIN_ACTIVE active students the page is 'locked': the
 * count, how many are missing, and the invite. Nothing else.
 *
 * Names: aliases only, and only after the student's own weekly entry was read
 * and is visible (valid alias, not `hidden`), the leaderboard's opt-out rule.
 * The collectives payload alone is not trusted for names.
 */
import { rankTeams, teamStandingFor, normalizeName, aggregateBy, type GroupRanking, type LeaderboardEntry } from '../../../shared/leaderboardAgg';
import { schoolKey, seedSchoolByKey } from '../../../shared/schools';
import { displaySchoolName } from '../components/arena/schoolName';
import { SCHOOL_PAGE_MIN_ACTIVE, SCHOOL_PAGE_CANDIDATES } from '../config/schoolPage';

/** A student's public weekly entry, as read (null = no entry, unreadable or hidden). */
export type VisibleEntry = { alias: string; avatar?: string; activeDays?: number | null };

export type SchoolPageInput = {
  /** The student's school as stored on their profile. */
  school: string | null | undefined;
  /** This week's school collectives (useCollectives('school', 'week')). */
  groups: GroupRanking[] | null | undefined;
  /** This week's entries of the checked students, by uid; null = not visible. */
  visible?: Record<string, VisibleEntry | null>;
  /** Last week's XP of the checked students, by uid (0 = no entry last week). */
  lastWeekXp?: Record<string, number>;
  /**
   * Last week's total XP of the whole school, aggregated from last week's
   * board entries exactly as the collectives endpoint aggregates this week's
   * (schoolLastWeekTotal). Same scope as `group.totalXp`, and the same number
   * on every phone. null/0 = no base: the goal is hidden.
   */
  lastWeekTotal?: number | null;
  minActive?: number;
};

export type HonourKind = 'champion' | 'progress' | 'regular';
export type Honour = { kind: HonourKind; uid: string; alias: string; avatar?: string; value: number };

type Head = { name: string; monogram: string; city: string | null };
export type SchoolPage =
  | { state: 'none' }
  | (Head & { state: 'locked'; active: number; min: number; need: number })
  | (Head & {
      state: 'open';
      active: number;
      /** 1-based among qualified schools this week; null when unranked. */
      rank: number | null;
      /** Qualified schools this week. */
      of: number;
      weekXp: number;
      /** null = no fixed base for this week (last week unknown): the section is hidden. */
      goal: { target: number; done: number } | null;
      honours: Honour[];
    });

/** Initials for the monogram tile: "Collège Saint-Pierre" → "CS". */
export function monogramOf(name: string): string {
  const words = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const strong = words.filter((x) => x.length > 2 || /^[A-Z0-9]{2,}$/.test(x));
  const pick = (strong.length ? strong : words).slice(0, 2).map((x) => x[0]).join('');
  return (pick || name.slice(0, 2)).toUpperCase();
}

/**
 * The week's shared goal, in XP (the board counts XP, not questions): last
 * week's total XP of the whole school plus 10 %, rounded up to 100, never
 * under 100. Never this week's XP (R1 bug: a goal derived from what the
 * students are earning moved with them and always read ~90 %).
 */
export function schoolGoalTarget(base: number): number {
  const b = Number.isFinite(base) && base > 0 ? base : 0;
  // ×11/1000 instead of ×1.1/100: 1000 × 1.1 is 1100.0000000000002 in floats.
  return Math.max(100, Math.ceil((b * 11) / 1000) * 100);
}

/**
 * The view model. Order of the honours is fixed (champion, progress,
 * regular); one that cannot be proven from the data read is left out.
 */
export function buildSchoolPage(input: SchoolPageInput): SchoolPage {
  const raw = String(input.school ?? '').trim();
  if (!raw) return { state: 'none' };
  const min = input.minActive ?? SCHOOL_PAGE_MIN_ACTIVE;
  const key = normalizeName(raw);
  const groups = input.groups ?? [];
  const group = groups.find((g) => g.key === key) ?? null;

  const seed = seedSchoolByKey(schoolKey(raw));
  const name = displaySchoolName(group?.label || raw);
  const head: Head = {
    name,
    monogram: seed?.shortName ? seed.shortName.toUpperCase() : monogramOf(name),
    city: seed?.city || seed?.commune || null,
  };

  const active = group && Number.isFinite(Number(group.members)) ? Number(group.members) : 0;
  if (active < min) return { ...head, state: 'locked', active, min, need: min - active };

  const standings = rankTeams(groups);
  const mine = teamStandingFor(standings, raw);
  const of = standings.filter((s) => s.qualified).length;
  const weekXp = Math.max(0, Number(group!.totalXp) || 0);

  const visible = input.visible ?? {};
  const last = input.lastWeekXp ?? {};
  const members = [...(group!.topMembers ?? [])].sort((a, b) => b.xp - a.xp);
  const shown = (uid: string) => {
    const v = visible[uid];
    return v && /\p{L}/u.test(v.alias) ? v : null;
  };

  const honours: Honour[] = [];
  // Champion: the first student by XP whose own entry is visible.
  const champ = members.find((m) => m.xp > 0 && shown(m.uid));
  if (champ) honours.push({ kind: 'champion', uid: champ.uid, alias: shown(champ.uid)!.alias, avatar: shown(champ.uid)!.avatar, value: champ.xp });

  // Biggest progress (this week's XP minus last week's), among the students
  // checked. A gain can never exceed this week's XP, so the winner is proven
  // only when no unchecked student has more XP this week than the gain.
  const checked = members.filter((m) => m.uid in last);
  let best: { uid: string; gain: number } | null = null;
  for (const m of checked) {
    if (!shown(m.uid)) continue;
    const gain = m.xp - Math.max(0, Number(last[m.uid]) || 0);
    if (gain > 0 && (!best || gain > best.gain)) best = { uid: m.uid, gain };
  }
  // Students the payload did not carry (it is capped) have at most the last
  // carried student's XP.
  const notCarried = members.length < active ? (members[members.length - 1]?.xp ?? 0) : 0;
  const uncheckedMax = members.filter((m) => !(m.uid in last)).reduce((n, m) => Math.max(n, m.xp), notCarried);
  if (best && best.gain >= uncheckedMax) {
    honours.push({ kind: 'progress', uid: best.uid, alias: shown(best.uid)!.alias, avatar: shown(best.uid)!.avatar, value: best.gain });
  }

  // Most regular (active days this week): only when the entries carry the
  // days, and only proven when every student was checked or one has all 7.
  let reg: { uid: string; days: number; xp: number } | null = null;
  for (const m of members) {
    const v = shown(m.uid);
    const days = v?.activeDays;
    if (typeof days !== 'number' || !(days > 0)) continue;
    if (!reg || days > reg.days || (days === reg.days && m.xp > reg.xp)) reg = { uid: m.uid, days: Math.min(7, days), xp: m.xp };
  }
  const allChecked = members.length >= active && members.every((m) => m.uid in visible);
  if (reg && (allChecked || reg.days >= 7)) {
    honours.push({ kind: 'regular', uid: reg.uid, alias: shown(reg.uid)!.alias, avatar: shown(reg.uid)!.avatar, value: reg.days });
  }

  // Target and progress share one scope (the whole school on the board) and
  // one source (the board entries), so every phone shows the same goal.
  // R2 bug: the target summed only the few students whose entries were read
  // while progress summed everyone, so the goal was met on day one.
  const base = Number(input.lastWeekTotal);
  const goal = Number.isFinite(base) && base > 0 ? { target: schoolGoalTarget(base), done: weekXp } : null;

  return { ...head, state: 'open', active, rank: mine?.qualified ? mine.rank : null, of, weekXp, goal, honours };
}

/**
 * Last week's total XP of one school, from last week's board entries,
 * aggregated with the same function the collectives endpoint uses for this
 * week's `totalXp` (entries without a valid alias are dropped by the caller,
 * as the endpoint does). Last week is closed, so every phone that reads the
 * same entries gets the same number. 0 when the school was not on the board.
 */
export function schoolLastWeekTotal(entries: LeaderboardEntry[] | null | undefined, school: string | null | undefined): number {
  const key = normalizeName(String(school ?? ''));
  if (!key) return 0;
  const g = aggregateBy(entries ?? [], 'school', 0).find((x) => x.key === key);
  return g ? Math.max(0, Number(g.totalXp) || 0) : 0;
}

/** The uids whose weekly entries the hook reads (top students by XP). */
export function schoolCandidates(groups: GroupRanking[] | null | undefined, school: string | null | undefined, n = SCHOOL_PAGE_CANDIDATES): string[] {
  const key = normalizeName(String(school ?? ''));
  const g = (groups ?? []).find((x) => x.key === key);
  return [...(g?.topMembers ?? [])].sort((a, b) => b.xp - a.xp).slice(0, n).map((m) => m.uid).filter(Boolean);
}

/* ── Dev preview (screenshots only) ────────────────────────────────────────
 * `schoolPagePreviewOn(__DEV__, flag)` is the only way in: false whenever
 * `dev` is false, whatever the flag, so a production build can never show the
 * sample. The sample is obviously fake (school "École Exemple", aliases
 * "Exemple A…") so a screenshot cannot pass for real data. */
export function schoolPagePreviewOn(dev: boolean, flag: unknown): boolean {
  return dev === true && (flag === true || flag === 1 || flag === '1' || flag === 'true');
}

export function previewSchoolInput(): SchoolPageInput {
  const members = [
    { uid: 'demo-a', displayName: 'Exemple A.', xp: 1240 },
    { uid: 'demo-b', displayName: 'Exemple B.', xp: 980 },
    { uid: 'demo-c', displayName: 'Exemple C.', xp: 760 },
    { uid: 'demo-d', displayName: 'Exemple D.', xp: 540 },
    { uid: 'demo-e', displayName: 'Exemple E.', xp: 420 },
    { uid: 'demo-f', displayName: 'Exemple F.', xp: 310 },
    { uid: 'demo-g', displayName: 'Exemple G.', xp: 220 },
    { uid: 'demo-h', displayName: 'Exemple H.', xp: 150 },
  ];
  const mk = (label: string, total: number, n: number, rank: number): GroupRanking => ({
    key: normalizeName(label), label, totalXp: total, members: n, avgXp: Math.round(total / n), rank, topMembers: [],
  });
  const mine: GroupRanking = { ...mk('École Exemple', 4620, 14, 3), topMembers: members };
  // 30 other sample schools: two ahead of École Exemple, the rest behind.
  const others = Array.from({ length: 30 }, (_, i) => {
    const top = i < 2 ? 4000 - i * 500 : 700 - i * 15;
    return { ...mk(`Démo ${i + 1}`, top * 5, 6, i + 1), topMembers: Array.from({ length: 5 }, (_, j) => ({ uid: `o${i}-${j}`, displayName: 'x', xp: top - j * 10 })) };
  });
  const visible: Record<string, VisibleEntry> = Object.fromEntries(members.map((m, i) => [m.uid, { alias: m.displayName, activeDays: [5, 4, 7, 3, 6, 2, 4, 1][i] }]));
  const lastWeekXp: Record<string, number> = { 'demo-a': 1100, 'demo-b': 360, 'demo-c': 500, 'demo-d': 600, 'demo-e': 650, 'demo-f': 700, 'demo-g': 500, 'demo-h': 400 };
  return { school: 'École Exemple', groups: [...others, mine], visible, lastWeekXp, lastWeekTotal: 5200 };
}
