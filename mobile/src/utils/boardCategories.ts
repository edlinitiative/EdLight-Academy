/**
 * Classements: the category boards (Ted, TestFlight 2026-12-29: "all types of
 * classement: best at this, best at that, per category; most people feel
 * appreciated; some prizes worth more").
 *
 * Pure view model over what the app can already read, nothing estimated:
 *   progress    this week's XP minus last week's, from the two weekly boards
 *               (leaderboards/{week}/entries, top N each). A gain counts only
 *               when last week's XP is known: the student is on last week's
 *               list, or that list is complete (shorter than N), so absence
 *               means 0.
 *   records     the per-game record holders (leaderboards/records).
 *   school      the student's school's visible players this week.
 *   city        the student's city's visible players this week.
 *   department  the départements ranked by total XP this week (collectives).
 *   cities      the cities ranked by total XP this week (collectives, R7).
 *   newcomers   this week's players who were not on last week's board, when
 *               that board is complete (so absence proves they are new, R7).
 *
 * Not built because no public data carries it (said in the report, never
 * faked): per subject, streak / regularity, newcomers, per class.
 *
 * Names: aliases only, entries with a valid alias and not `hidden` (the
 * board's opt-out rule). A category with nothing to show is left out.
 */
import { normalizeName, type GroupRanking } from '../../../shared/leaderboardAgg';

export type CategoryKey = 'progress' | 'records' | 'newcomers' | 'school' | 'city' | 'cities' | 'department';
/** What a category's medal is worth (Ted: "some prizes worth more"). */
export type CategoryTier = 'gold' | 'silver' | 'bronze';

export const CATEGORY_TIER: Record<CategoryKey, CategoryTier> = {
  progress: 'gold',
  records: 'gold',
  school: 'silver',
  city: 'silver',
  newcomers: 'silver',
  cities: 'bronze',
  department: 'bronze',
};

export type CategoryRow = {
  key: string;
  /** 1-based place in the category. */
  place: number;
  name: string;
  /** The number shown on the right ("+420", "44"). */
  value: number;
  unit: 'XP' | 'pts';
  /** Signed gain (progress): shown with a "+". */
  signed?: boolean;
  /** A game id (records): the row's art and its game name. */
  gameId?: string;
  avatar?: string;
  uid?: string;
  isMe: boolean;
};

export type BoardCategory = {
  key: CategoryKey;
  tier: CategoryTier;
  /** For the school / city / department titles ("Collège X", "Jacmel"). */
  label?: string;
  rows: CategoryRow[];
  /** The student's own place in this category (null = not in it). */
  myPlace: number | null;
  /** Records: how many records the student holds. */
  myCount?: number;
  /** The student's own row when it falls below the cut (shown under the list). */
  meRow?: CategoryRow | null;
  /** A short board (< 3 rows) the student is not on: show "Toi" + one nudge line (R7). */
  nudge?: boolean;
};

type Entry = {
  id?: string;
  uid?: string;
  displayName?: string;
  xp?: number;
  school?: string | null;
  city?: string | null;
  department?: string | null;
  hidden?: boolean;
  avatar?: string;
};
export type GameRecord = { score: number; displayName: string; uid?: string; avatar?: string };

export type CategoriesInput = {
  myUid: string | null;
  /** This week's top entries (raw, XP desc), and how many were asked for. */
  thisWeek: Entry[] | null | undefined;
  lastWeek: Entry[] | null | undefined;
  fetchSize: number;
  records: Record<string, GameRecord> | null | undefined;
  /** Game ids in display order (records rows follow it). */
  gameIds: string[];
  departments: GroupRanking[] | null | undefined;
  /** City collectives (R7); optional. */
  cities?: GroupRanking[] | null;
  mySchool?: string | null;
  myCity?: string | null;
  myDepartment?: string | null;
  /** Rows per category. */
  top?: number;
};

const idOf = (e: Entry) => String(e.id ?? e.uid ?? '');
const xpOf = (e: Entry) => Math.max(0, Number(e.xp) || 0);
export const isPublicEntry = (e: Entry | null | undefined): e is Entry =>
  !!e && e.hidden !== true && /\p{L}/u.test(String(e.displayName ?? ''));

/** Biggest gains this week, proven against last week's board. */
export function progressRows(input: Pick<CategoriesInput, 'thisWeek' | 'lastWeek' | 'fetchSize' | 'myUid'>): CategoryRow[] {
  const now = (input.thisWeek ?? []).filter(isPublicEntry);
  const before = input.lastWeek ?? [];
  const lastComplete = before.length < input.fetchSize;
  const lastXp = new Map(before.map((e) => [idOf(e), xpOf(e)]));
  const gains: { e: Entry; gain: number }[] = [];
  for (const e of now) {
    const id = idOf(e);
    if (!id) continue;
    const known = lastXp.has(id) || lastComplete;
    if (!known) continue;
    const gain = xpOf(e) - (lastXp.get(id) ?? 0);
    if (gain > 0) gains.push({ e, gain });
  }
  gains.sort((a, b) => b.gain - a.gain);
  return gains.map(({ e, gain }, i) => ({
    key: idOf(e), place: i + 1, name: String(e.displayName), value: gain, unit: 'XP' as const, signed: true,
    avatar: e.avatar, uid: idOf(e), isMe: !!input.myUid && idOf(e) === input.myUid,
  }));
}

/** This week's visible players whose `field` matches `value` (school / city). */
export function localRows(thisWeek: Entry[] | null | undefined, field: 'school' | 'city', value: string | null | undefined, myUid: string | null): CategoryRow[] {
  const key = normalizeName(String(value ?? ''));
  if (!key) return [];
  return (thisWeek ?? [])
    .filter((e) => isPublicEntry(e) && xpOf(e) > 0 && normalizeName(String(e[field] ?? '')) === key)
    .sort((a, b) => xpOf(b) - xpOf(a))
    .map((e, i) => ({ key: idOf(e), place: i + 1, name: String(e.displayName), value: xpOf(e), unit: 'XP' as const, avatar: e.avatar, uid: idOf(e), isMe: !!myUid && idOf(e) === myUid }));
}

/** One row per game that has a record, in the games' order. */
export function recordRows(records: Record<string, GameRecord> | null | undefined, gameIds: string[], myUid: string | null): CategoryRow[] {
  const rows: CategoryRow[] = [];
  for (const id of gameIds) {
    const r = records?.[id];
    if (!r || !(Number(r.score) > 0) || !/\p{L}/u.test(String(r.displayName ?? ''))) continue;
    rows.push({ key: id, place: rows.length + 1, name: String(r.displayName), value: Number(r.score), unit: 'pts', gameId: id, avatar: r.avatar, uid: r.uid, isMe: !!myUid && r.uid === myUid });
  }
  return rows;
}

/** This week's players absent from last week's COMPLETE board (else unprovable: none). */
export function newcomerRows(input: Pick<CategoriesInput, 'thisWeek' | 'lastWeek' | 'fetchSize' | 'myUid'>): CategoryRow[] {
  const before = input.lastWeek ?? [];
  if (!before.length || before.length >= input.fetchSize) return [];
  const seen = new Set(before.map(idOf));
  return (input.thisWeek ?? [])
    .filter((e) => isPublicEntry(e) && xpOf(e) > 0 && idOf(e) && !seen.has(idOf(e)))
    .sort((a, b) => xpOf(b) - xpOf(a))
    .map((e, i) => ({ key: idOf(e), place: i + 1, name: String(e.displayName), value: xpOf(e), unit: 'XP' as const, avatar: e.avatar, uid: idOf(e), isMe: !!input.myUid && idOf(e) === input.myUid }));
}

export function departmentRows(groups: GroupRanking[] | null | undefined, myDepartment: string | null | undefined): CategoryRow[] {
  const mine = normalizeName(String(myDepartment ?? ''));
  return [...(groups ?? [])]
    .filter((g) => Number(g.totalXp) > 0 && String(g.label ?? '').trim())
    .sort((a, b) => Number(b.totalXp) - Number(a.totalXp))
    .map((g, i) => ({ key: g.key, place: i + 1, name: g.label, value: Number(g.totalXp) || 0, unit: 'XP' as const, isMe: !!mine && g.key === mine }));
}

/** The categories with data, in display order; each list cut to `top`, the student's place kept. */
export function buildBoardCategories(input: CategoriesInput): BoardCategory[] {
  const top = input.top ?? 5;
  const out: BoardCategory[] = [];
  const push = (key: CategoryKey, rows: CategoryRow[], extra: Partial<BoardCategory> = {}) => {
    if (!rows.length) return;
    const me = rows.find((r) => r.isMe);
    out.push({ key, tier: CATEGORY_TIER[key], rows: rows.slice(0, top), myPlace: me ? me.place : null, meRow: me && me.place > top ? me : null, ...extra });
  };
  const progress = progressRows(input);
  push('progress', progress);
  // A short progress board the student is not on: their own row at +0 and a nudge.
  const p0 = out.find((c) => c.key === 'progress');
  if (p0 && p0.rows.length < 3 && !p0.myPlace && input.myUid) {
    const mine = (input.thisWeek ?? []).find((e) => idOf(e) === input.myUid);
    p0.meRow = { key: `me-${input.myUid}`, place: 0, name: String(mine?.displayName ?? ''), value: 0, unit: 'XP', signed: true, avatar: mine?.avatar, uid: input.myUid, isMe: true };
    p0.nudge = true;
  }
  const rec = recordRows(input.records, input.gameIds, input.myUid);
  // Records are one per game, not a ranking: every game is shown, no cut.
  if (rec.length) {
    const mine = rec.filter((r) => r.isMe).length;
    out.push({ key: 'records', tier: CATEGORY_TIER.records, rows: rec, myPlace: null, myCount: mine });
  }
  // A local board needs someone besides the student to be a classement.
  const school = localRows(input.thisWeek, 'school', input.mySchool, input.myUid);
  if (school.some((r) => !r.isMe)) push('school', school, { label: String(input.mySchool ?? '') });
  const city = localRows(input.thisWeek, 'city', input.myCity, input.myUid);
  if (city.some((r) => !r.isMe)) push('city', city, { label: String(input.myCity ?? '') });
  const fresh = newcomerRows(input);
  if (fresh.length >= 2) push('newcomers', fresh);
  const cities = departmentRows(input.cities, input.myCity);
  if (cities.length >= 2) push('cities', cities);
  const deps = departmentRows(input.departments, input.myDepartment);
  if (deps.length >= 2) push('department', deps);
  return out;
}

/** "1re" / "2e" (French ordinal, feminine place) and Kreyòl. */
export function placeWord(n: number, t: (fr: string, ht: string) => string): string {
  return t(n === 1 ? '1re' : `${n}e`, n === 1 ? '1ye' : `${n}yèm`);
}
