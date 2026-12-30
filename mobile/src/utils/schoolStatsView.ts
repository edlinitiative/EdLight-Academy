/**
 * The Mon école view of a public `schoolStats` document (shared/schoolStats):
 * the sections to show, already worded, each one present only when it has
 * data. The k-anonymity gate is re-applied here (a row under the document's
 * `minN`, or under 5, is dropped) so a malformed document can never show a
 * count the cron would not have published.
 */
import {
  CLASS_ORDER, SCHOOL_STATS_MIN, memberTag, weekPeriodOf, type SchoolStatsDoc, type TopStudent,
} from '../../../shared/schoolStats';
import { SUBJECT_META } from './subjectMeta';
import { GAMES } from '../data/games';
import { displayLevel } from './courseName';

export type StatsRow = { key: string; label: string; n: number };
export type SchoolStatsView = {
  /** Active students in the period (the doc's own count: every part below is a part of it). */
  active: number;
  /** XP of the school in the period, when the doc has it. */
  xp: number | null;
  /** The closed week the numbers cover (YYYY-MM-DD), null for the dev preview. */
  period: { start: string; end: string } | null;
  subjects: Array<StatsRow & { subjectName: string }>;
  games: Array<StatsRow & { gameId: string }>;
  classes: StatsRow[];
  bacPrep: number | null;
  tournaments: StatsRow[];
  top: Array<TopStudent & { place: number; mine: boolean }>;
  meListed: boolean;
  region: { department: string; rank: number; of: number; active: number | null } | null;
};

const gate = (n: unknown, min: number) => (Number.isFinite(Number(n)) && Number(n) >= min ? Math.floor(Number(n)) : 0);

export function schoolStatsView(doc: SchoolStatsDoc | null | undefined, opts: { uid: string | null; lang: 'fr' | 'ht' }): SchoolStatsView | null {
  if (!doc || typeof doc !== 'object') return null;
  const min = Math.max(SCHOOL_STATS_MIN, Number(doc.minN) || 0);
  const active = gate(doc.activeThisWeek, min);
  if (!active) return null;
  const ht = opts.lang === 'ht';

  const subjects = (doc.topSubjects ?? [])
    .map((s) => {
      const meta = SUBJECT_META[String(s?.subject ?? '').toUpperCase()];
      return meta ? { key: s.subject, label: ht ? meta.nameHt : meta.name, subjectName: meta.name, n: gate(s.students, min) } : null;
    })
    .filter((r): r is StatsRow & { subjectName: string } => !!r && r.n > 0)
    .slice(0, 5);

  const games = (doc.topGames ?? [])
    .map((g) => {
      const game = GAMES.find((x) => x.id === g?.game);
      return game ? { key: game.id, gameId: game.id, label: ht ? game.nameHt : game.name, n: gate(g.players, min) } : null;
    })
    .filter((r): r is StatsRow & { gameId: string } => !!r && r.n > 0)
    .slice(0, 5);

  let classes = (CLASS_ORDER as readonly string[])
    .map((c) => ({ key: c, label: displayLevel(c), n: gate(doc.byClass?.[c], min) }))
    .filter((r) => r.n > 0);
  // One source, one period (R7): the parts can never add up to more than the
  // actives. A document that says otherwise shows no class breakdown at all.
  if (classes.reduce((a, c) => a + c.n, 0) > active) classes = [];

  let bac = gate(doc.bacPrep, min);
  if (bac > active) bac = 0;

  const tournaments = (doc.popularTournaments ?? [])
    .map((x) => ({ key: String(x?.id ?? ''), label: String(x?.title ?? '').trim(), n: gate(x?.players, min) }))
    .filter((r) => r.key && r.label && r.n > 0)
    .slice(0, 3);

  const myTag = opts.uid && doc.weekId ? memberTag(opts.uid, doc.weekId) : null;
  const top = (doc.topStudents ?? [])
    .filter((s) => s && /\p{L}/u.test(String(s.alias ?? '')) && Number(s.xpWeek) > 0)
    .slice(0, 5)
    .map((s, i) => ({ ...s, place: i + 1, mine: !!myTag && s.tag === myTag }));

  const r = doc.regional;
  const region = r && r.department && Number(r.rank) > 0 && Number(r.of) > 0
    ? { department: String(r.department), rank: Math.floor(Number(r.rank)), of: Math.floor(Number(r.of)), active: gate(r.activeInDepartment, min) || null }
    : null;

  const p = doc.periodStart && doc.periodEnd ? { periodStart: doc.periodStart, periodEnd: doc.periodEnd } : weekPeriodOf(doc.weekId);
  const period = p && /^\d{4}-\d{2}-\d{2}$/.test(p.periodStart) && /^\d{4}-\d{2}-\d{2}$/.test(p.periodEnd) ? { start: p.periodStart, end: p.periodEnd } : null;
  const xp = Number(doc.xpWeek) > 0 ? Math.floor(Number(doc.xpWeek)) : null;

  return { active, xp, period, subjects, games, classes, bacPrep: bac || null, tournaments, top, meListed: top.some((s) => s.mine), region };
}

/** Nothing worth a section (the screen then keeps its own empty state). */
export function isEmptyView(v: SchoolStatsView | null): boolean {
  return !v || (!v.subjects.length && !v.games.length && !v.classes.length && !v.bacPrep && !v.tournaments.length && !v.top.length && !v.region);
}

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan', 'fev', 'mas', 'avr', 'me', 'jen', 'jiy', 'out', 'sep', 'okt', 'nov', 'des'];

/**
 * The period of a stats block, said plainly: "Semaine du 21 au 27 déc.",
 * across months "Semaine du 29 déc. au 4 janv." (HT: "Semèn 21 rive 27 des").
 */
export function periodLabel(period: { start: string; end: string } | null | undefined, lang: 'fr' | 'ht'): string | null {
  if (!period) return null;
  const [, sm, sd] = period.start.split('-').map(Number);
  const [, em, ed] = period.end.split('-').map(Number);
  if (!sm || !sd || !em || !ed) return null;
  const M = lang === 'ht' ? MONTHS_HT : MONTHS_FR;
  const sameMonth = sm === em;
  if (lang === 'ht') return sameMonth ? `Semèn ${sd} rive ${ed} ${M[em - 1]}` : `Semèn ${sd} ${M[sm - 1]} rive ${ed} ${M[em - 1]}`;
  const d1 = sd === 1 ? '1er' : String(sd);
  const d2 = ed === 1 ? '1er' : String(ed);
  return sameMonth ? `Semaine du ${d1} au ${d2} ${M[em - 1]}` : `Semaine du ${d1} ${M[sm - 1]} au ${d2} ${M[em - 1]}`;
}
