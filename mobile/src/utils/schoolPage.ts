/**
 * Mon école page: the pure view model (Ted, 2026-12-28).
 *
 * Inputs are only what the app already reads from the weekly board: this
 * week's school collectives (members, team rank, XP, top members) and the
 * public weekly entries of the school's top few students, this week and last
 * week. Nothing is estimated except the shared goal, which is derived from
 * last week's school collectives (same endpoint, same aggregation as this
 * week's) and says so in code.
 *
 * Below SCHOOL_PAGE_MIN_ACTIVE active students the page is 'locked': the
 * count, how many are missing, the invite, and the school's real place by the
 * Arène rule (schoolStatus), which can already be ranked at 5.
 *
 * Names: aliases only, and only after the student's own weekly entry was read
 * and is visible (valid alias, not `hidden`), the leaderboard's opt-out rule.
 * The collectives payload alone is not trusted for names.
 */
import { rankTeams, teamStandingFor, normalizeName, TEAM_SIZE, type GroupRanking } from '../../../shared/leaderboardAgg';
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
   * Last week's total XP of the whole school: schoolTotalIn() over last
   * week's collectives, the same endpoint and function as this week's
   * `group.totalXp`, and the same number on every phone (a closed week).
   * null/0 = no base: the goal is hidden.
   */
  lastWeekTotal?: number | null;
  minActive?: number;
};

export type HonourKind = 'champion' | 'progress' | 'regular';
export type Honour = { kind: HonourKind; uid: string; alias: string; avatar?: string; value: number };

/* ── ONE ranking rule (Lead R4) ────────────────────────────────────────────
 * A school is "classée" by the Arène rule only: TEAM_SIZE active students on
 * this week's board (rankTeams / teamStandingFor). Mon école's header, the
 * Arène "Ton école" row and Accueil's Mon école row all read schoolStatus()
 * and word it with schoolStatusText(). SCHOOL_PAGE_MIN_ACTIVE is a different
 * gate (it opens the page's extra stats) and never says "classement". */
export type SchoolStatus = {
  /** Students from the school on this week's board (the "élèves actifs"). */
  members: number;
  ranked: boolean;
  /** 1-based among ranked schools; null when not ranked. */
  rank: number | null;
  /** Ranked schools this week. */
  of: number;
  /** Active students still needed to be ranked (0 once ranked). */
  playersNeeded: number;
  teamSize: number;
};

export function schoolStatus(groups: GroupRanking[] | null | undefined, school: string | null | undefined): SchoolStatus | null {
  if (!String(school ?? '').trim()) return null;
  const standings = rankTeams(groups ?? []);
  const mine = teamStandingFor(standings, school);
  const of = standings.filter((s) => s.qualified).length;
  const members = mine ? Math.max(0, Number(mine.members) || 0) : 0;
  const ranked = !!mine?.qualified && mine.rank > 0;
  return { members, ranked, rank: ranked ? mine!.rank : null, of, playersNeeded: ranked ? 0 : Math.max(0, TEAM_SIZE - members), teamSize: TEAM_SIZE };
}

type T = (fr: string, ht: string) => string;
/** "1re" / "3e" (une école), Kreyòl "1ye" / "3yèm". */
export function schoolRankWord(rank: number, t: T): string {
  return t(rank === 1 ? '1re' : `${rank}e`, rank === 1 ? '1ye' : `${rank}yèm`);
}
/** "élève actif" / "élèves actifs" with the count. */
export function activeStudents(n: number, t: T): string {
  return t(`${n} élève${n > 1 ? 's' : ''} actif${n > 1 ? 's' : ''}`, `${n} elèv aktif`);
}
/**
 * The one wording of a school's place: "3e sur 31" when ranked, else
 * "Encore 2 élèves actifs pour être classée" (same noun as the page gate).
 */
export function schoolStatusText(s: SchoolStatus, t: T): string {
  if (s.ranked && s.rank) return t(`${schoolRankWord(s.rank, t)} sur ${s.of}`, `${schoolRankWord(s.rank, t)} sou ${s.of}`);
  const n = s.playersNeeded;
  return t(`Encore ${activeStudents(n, t)} pour être classée`, `Ankò ${activeStudents(n, t)} pou l klase`);
}
/**
 * The same place, short, for the Mon école header: "3e sur 31" or "Pas
 * encore classée" (the header has no room for the count; the Arène row
 * carries it). Same source, so the two can never disagree.
 */
export function schoolPlaceShort(s: SchoolStatus, t: T): string {
  return s.ranked ? schoolStatusText(s, t) : t('Pas encore classée', 'Poko klase');
}
/** The page gate's line (never "classement"). */
export function schoolUnlockText(need: number, t: T): string {
  return t(`Encore ${activeStudents(need, t)} pour ouvrir la page de l’école`, `Ankò ${activeStudents(need, t)} pou louvri paj lekòl la`);
}

/**
 * R5 (one threshold story): the seats the locked page shows. Until the
 * school is classée, the target is the Arène rule (TEAM_SIZE active students,
 * the same number the Arène "Ton école" row counts down), so the two tabs say
 * the same thing in the same session. Once classée, the target becomes the
 * page gate (SCHOOL_PAGE_MIN_ACTIVE).
 */
export type SchoolSeats = { stage: 'rank' | 'page'; count: number; target: number; need: number };
export function schoolSeats(status: SchoolStatus, active: number, min: number): SchoolSeats {
  if (!status.ranked) {
    const target = status.teamSize;
    const count = Math.max(0, status.members);
    return { stage: 'rank', count, target, need: Math.max(0, status.playersNeeded) };
  }
  const count = Math.max(0, active);
  return { stage: 'page', count, target: min, need: Math.max(0, min - count) };
}
/** The line under the seats headline: what the target opens (no number: the headline has it). */
export function schoolSeatsGoal(stage: SchoolSeats['stage'], t: T): string {
  return stage === 'rank'
    ? t('pour classer l’école dans l’Arène', 'pou lekòl la klase nan Arèn nan')
    : t('pour ouvrir la page de l’école', 'pou louvri paj lekòl la');
}

type Head = { name: string; monogram: string; city: string | null };
type Place = {
  /** 1-based among qualified schools this week; null when unranked. */
  rank: number | null;
  /** Qualified schools this week. */
  of: number;
  status: SchoolStatus;
};
export type SchoolPage =
  | { state: 'none' }
  | (Head & Place & { state: 'locked'; active: number; min: number; need: number })
  | (Head & Place & {
      state: 'open';
      active: number;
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
  const status = schoolStatus(groups, raw)!;
  const place: Place = { rank: status.rank, of: status.of, status };
  if (active < min) return { ...head, ...place, state: 'locked', active, min, need: min - active };

  const weekXp = schoolTotalIn(groups, raw);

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

  return { ...head, ...place, state: 'open', active, weekXp, goal, honours };
}

/**
 * One school's total XP in a collectives payload (GET
 * /api/leaderboard/collectives). The goal reads this week's total and last
 * week's total through this one function, from the same endpoint, so target
 * and progress share one source and one scope (the endpoint's entry cap,
 * alias filter and aggregation). 0 when the school is not in the payload.
 */
export function schoolTotalIn(groups: GroupRanking[] | null | undefined, school: string | null | undefined): number {
  const key = normalizeName(String(school ?? ''));
  if (!key) return 0;
  const g = (groups ?? []).find((x) => x.key === key);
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
