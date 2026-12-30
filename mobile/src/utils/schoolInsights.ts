/**
 * Mon école: what the school's students are doing (Ted, TestFlight
 * 2026-12-29: "what students at my school study, games they play, schools in
 * the area… empty states with a course of action, premade social posts").
 *
 * Pure, over public board data only:
 *   myPlace   the student's place among the school's players this week
 *             (school collectives' topMembers, XP desc).
 *   records   the games whose community record is held by a student of the
 *             school (leaderboards/records holder uid ∈ the school's players).
 *   nearby    the schools of the student's city this week, from this week's
 *             top board entries (each entry carries school + city).
 *   story     the premade caption of the share post, by the school's state.
 *
 * What students study, counts per class and Bac preparation are not on any
 * public record (progress and grade are private per student), so they are
 * not shown.
 */
import { normalizeName, type GroupRanking } from '../../../shared/leaderboardAgg';
import { displaySchoolName } from '../components/arena/schoolName';
import type { GameRecord } from './boardCategories';

type Entry = { id?: string; uid?: string; displayName?: string; xp?: number; school?: string | null; city?: string | null; hidden?: boolean };
const idOf = (e: Entry) => String(e.id ?? e.uid ?? '');
const xpOf = (e: Entry) => Math.max(0, Number(e.xp) || 0);

export type MyPlace = { place: number; of: number; xp: number };

export function myPlaceInSchool(groups: GroupRanking[] | null | undefined, school: string | null | undefined, myUid: string | null): MyPlace | null {
  const key = normalizeName(String(school ?? ''));
  if (!key || !myUid) return null;
  const g = (groups ?? []).find((x) => x.key === key);
  if (!g) return null;
  const sorted = [...(g.topMembers ?? [])].sort((a, b) => b.xp - a.xp);
  const i = sorted.findIndex((m) => m.uid === myUid);
  if (i < 0 || !(sorted[i].xp > 0)) return null;
  return { place: i + 1, of: Math.max(Number(g.members) || 0, sorted.length), xp: sorted[i].xp };
}

/**
 * The uids known to play for the school this week (collectives + board
 * entries). A student hidden from the board is never one of them (R7: the
 * records list must not tie a hidden student to their school), even when an
 * older collectives snapshot still carries them.
 */
export function schoolPlayerUids(groups: GroupRanking[] | null | undefined, entries: Entry[] | null | undefined, school: string | null | undefined): Set<string> {
  const key = normalizeName(String(school ?? ''));
  const out = new Set<string>();
  if (!key) return out;
  const hidden = new Set((entries ?? []).filter((e) => e.hidden === true).map(idOf).filter(Boolean));
  const g = (groups ?? []).find((x) => x.key === key);
  for (const m of g?.topMembers ?? []) if (m.uid && !hidden.has(m.uid)) out.add(m.uid);
  for (const e of entries ?? []) if (e.hidden !== true && normalizeName(String(e.school ?? '')) === key && idOf(e)) out.add(idOf(e));
  return out;
}

export type SchoolRecord = { gameId: string; holder: string; score: number; isMe: boolean };

export function schoolRecords(records: Record<string, GameRecord> | null | undefined, players: Set<string>, gameIds: string[], myUid: string | null): SchoolRecord[] {
  const out: SchoolRecord[] = [];
  for (const id of gameIds) {
    const r = records?.[id];
    if (!r?.uid || !players.has(r.uid) || !(Number(r.score) > 0) || !/\p{L}/u.test(String(r.displayName ?? ''))) continue;
    out.push({ gameId: id, holder: String(r.displayName), score: Number(r.score), isMe: !!myUid && r.uid === myUid });
  }
  return out;
}

export type NearbySchool = { key: string; name: string; players: number; xp: number; mine: boolean };

/** Schools of the student's city this week (players and XP on the board read). */
export function nearbySchools(entries: Entry[] | null | undefined, city: string | null | undefined, mySchool: string | null | undefined, max = 5): NearbySchool[] {
  const cityKey = normalizeName(String(city ?? ''));
  if (!cityKey) return [];
  const mine = normalizeName(String(mySchool ?? ''));
  const by = new Map<string, { names: Map<string, number>; players: number; xp: number }>();
  for (const e of entries ?? []) {
    if (e.hidden === true || normalizeName(String(e.city ?? '')) !== cityKey) continue;
    const raw = String(e.school ?? '').trim();
    const key = normalizeName(raw);
    if (!key || !(xpOf(e) > 0)) continue;
    const cur = by.get(key) ?? { names: new Map(), players: 0, xp: 0 };
    cur.names.set(raw, (cur.names.get(raw) ?? 0) + 1);
    cur.players += 1;
    cur.xp += xpOf(e);
    by.set(key, cur);
  }
  // Only a real neighbourhood: at least one school besides the student's.
  if (![...by.keys()].some((k) => k !== mine)) return [];
  return [...by.entries()]
    .map(([key, v]) => ({ key, name: displaySchoolName([...v.names.entries()].sort((a, b) => b[1] - a[1])[0][0]), players: v.players, xp: v.xp, mine: key === mine }))
    .sort((a, b) => b.xp - a.xp)
    .slice(0, max);
}

/* ── The share post ───────────────────────────────────────────────────────── */

export type StoryState =
  | { kind: 'forming'; need: number; count?: number; target?: number }
  | { kind: 'ranked'; rank: number; of: number }
  | { kind: 'page'; need: number; count?: number; target?: number };

export type SchoolStory = {
  /** The one sentence (a11y, captions). */
  headline: string;
  /** R7 story image: the big gold number ("3e", "3 / 5") and what it means ("sur 31 écoles cette semaine"). */
  hero: { value: string; caption: string };
  /** The student's own line ("Ted J. / 120 XP cette semaine"), null when nothing to say. */
  mine: string | null;
  /** The same, split for the image: the name (20pt) and the XP line under it. */
  name: string | null;
  xpLine: string | null;
  /** Premade captions for WhatsApp / Instagram (the first is the default). */
  captions: string[];
};

type T = (fr: string, ht: string) => string;
const nf = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function schoolStory(p: { school: string; short?: string | null; name?: string | null; weekXp?: number; state: StoryState; url: string }, t: T): SchoolStory {
  const s = p.short || displaySchoolName(p.school);
  const st = p.state;
  const headline = st.kind === 'ranked'
    ? t(`${s} est ${st.rank === 1 ? '1re' : `${st.rank}e`} sur ${st.of} cette semaine`, `${s} se ${st.rank === 1 ? '1ye' : `${st.rank}yèm`} sou ${st.of} semèn sa a`)
    : st.kind === 'forming'
      ? t(`Encore ${st.need} élève${st.need > 1 ? 's' : ''} et ${s} entre dans l’Arène`, `Ankò ${st.need} elèv epi ${s} antre nan Arèn nan`)
      : t(`Encore ${st.need} élève${st.need > 1 ? 's' : ''} pour ouvrir la page de ${s}`, `Ankò ${st.need} elèv pou louvri paj ${s}`);
  let hero: SchoolStory['hero'];
  if (st.kind === 'ranked') {
    hero = { value: st.rank === 1 ? t('1re', '1ye') : t(`${st.rank}e`, `${st.rank}yèm`), caption: t(`sur ${st.of} écoles cette semaine`, `sou ${st.of} lekòl semèn sa a`) };
  } else {
    const target = Math.max(1, Number(st.target) || 0);
    const count = Number.isFinite(Number(st.count)) ? Math.max(0, Math.min(target, Number(st.count))) : null;
    hero = count !== null && Number(st.target) > 0
      ? { value: `${count} / ${target}`, caption: st.kind === 'forming' ? t('élèves pour entrer dans l’Arène', 'elèv pou antre nan Arèn nan') : t('élèves pour ouvrir la page', 'elèv pou louvri paj la') }
      : { value: t(`+${st.need}`, `+${st.need}`), caption: st.kind === 'forming' ? t(`élève${st.need > 1 ? 's' : ''} pour entrer dans l’Arène`, 'elèv pou antre nan Arèn nan') : t(`élève${st.need > 1 ? 's' : ''} pour ouvrir la page`, 'elèv pou louvri paj la') };
  }
  const xp = Math.max(0, Number(p.weekXp) || 0);
  const name = p.name ? String(p.name) : null;
  const xpLine = name && xp > 0 ? t(`${nf(xp)} XP cette semaine`, `${nf(xp)} XP semèn sa a`) : null;
  const mine = name ? (xpLine ? `${name} / ${xpLine}` : name) : null;
  const captions = [
    st.kind === 'ranked'
      ? t(`${s} est ${st.rank === 1 ? '1re' : `${st.rank}e`} sur ${st.of} dans l’Arène d’EdLight Academy cette semaine. Viens jouer pour l’école : ${p.url}`,
        `${s} se ${st.rank === 1 ? '1ye' : `${st.rank}yèm`} sou ${st.of} nan Arèn EdLight Academy semèn sa a. Vin jwe pou lekòl la : ${p.url}`)
      : t(`Il manque ${st.need} élève${st.need > 1 ? 's' : ''} pour que ${s} soit ${st.kind === 'forming' ? 'classée dans l’Arène' : 'débloquée'} sur EdLight Academy. Rejoins-nous : ${p.url}`,
        `Ankò ${st.need} elèv pou ${s} ${st.kind === 'forming' ? 'klase nan Arèn nan' : 'louvri'} sou EdLight Academy. Vin jwenn nou : ${p.url}`),
    xp > 0
      ? t(`J’ai gagné ${nf(xp)} XP pour ${s} cette semaine sur EdLight Academy. À toi de jouer : ${p.url}`,
        `Mwen genyen ${nf(xp)} XP pou ${s} semèn sa a sou EdLight Academy. Se tou pa w : ${p.url}`)
      : t(`Je joue pour ${s} sur EdLight Academy. Viens réviser et jouer avec nous : ${p.url}`,
        `M ap jwe pou ${s} sou EdLight Academy. Vin revize epi jwe avè n : ${p.url}`),
  ];
  return { headline, hero, mine, name, xpLine, captions };
}
