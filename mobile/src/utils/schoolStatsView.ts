/**
 * The Mon école view of a public `schoolStats` document (shared/schoolStats):
 * the sections to show, already worded, each one present only when it has
 * data. The k-anonymity gate is re-applied here (a row under the document's
 * `minN`, or under 5, is dropped) so a malformed document can never show a
 * count the cron would not have published.
 */
import {
  CLASS_ORDER, SCHOOL_STATS_MIN, memberTag, type SchoolStatsDoc, type TopStudent,
} from '../../../shared/schoolStats';
import { SUBJECT_META } from './subjectMeta';
import { GAMES } from '../data/games';
import { displayLevel } from './courseName';

export type StatsRow = { key: string; label: string; n: number };
export type SchoolStatsView = {
  active: number;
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

  const classes = (CLASS_ORDER as readonly string[])
    .map((c) => ({ key: c, label: displayLevel(c), n: gate(doc.byClass?.[c], min) }))
    .filter((r) => r.n > 0);

  const bac = gate(doc.bacPrep, min);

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

  return { active, subjects, games, classes, bacPrep: bac || null, tournaments, top, meListed: top.some((s) => s.mine), region };
}

/** Nothing worth a section (the screen then keeps its own empty state). */
export function isEmptyView(v: SchoolStatsView | null): boolean {
  return !v || (!v.subjects.length && !v.games.length && !v.classes.length && !v.bacPrep && !v.tournaments.length && !v.top.length && !v.region);
}
