/**
 * Mon école, open page (R7, review 6: "11 sections, several single-row,
 * the same people twice"). What the school's students do, in as few blocks
 * as the data allows:
 *
 *   Les meilleurs de l'école  ONE list: the nightly top 5 (medals, XP) with the
 *                             live honours (Champion / Progression /
 *                             Régularité) as row meta; an honoured student who
 *                             is not in the top 5 gets one row. Nobody twice.
 *   En bref                   a 2×2 grid of the closed week (note: "Semaine du
 *                             21 au 27 déc."): actifs, XP, place in the
 *                             region, then Bac (only without an NS IV bar) or
 *                             the one popular tournament
 *   Ce qu'on étudie, Les jeux de l'école, Par classe, Tournois populaires,
 *   Records de l'école, Écoles près de toi
 *                             each only with ≥ 2 rows
 *   Aussi à l'école           every section that would have had ONE row,
 *                             folded into one list
 *
 * Every count from the aggregate already passed the ≥ 5 students rule
 * (shared/schoolStats, re-applied in utils/schoolStatsView).
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { PackRow, PackBar } from '../pack/PackKit';
import SectionTitle from '../ui/SectionTitle';
import Avatar from '../ui/Avatar';
import { IllustrationTile, SubjectTile, artFor, type IllustrationName } from '../illustrations';
import { GameArt } from '../games/gameArt';
import { SchoolCrest } from '../arena/art';
import { GAMES } from '../../data/games';
import { PlaceDisc } from '../leaderboard/BoardCategories';
import { tapLight } from '../../utils/haptics';
import { SCHOOL_FOREST as F } from './SchoolHero';
import { periodLabel, type SchoolStatsView } from '../../utils/schoolStatsView';
import type { SchoolRecord, NearbySchool } from '../../utils/schoolInsights';

type T = (fr: string, ht: string) => string;
const nf = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const students = (n: number, t: T) => t(`${n} élève${n > 1 ? 's' : ''}`, `${n} elèv`);
const players = (n: number, t: T) => t(`${n} joueur${n > 1 ? 's' : ''}`, `${n} jwè`);
const rankWord = (r: number, t: T) => (r === 1 ? t('1re', '1ye') : t(`${r}e`, `${r}yèm`));
const aliasKey = (a: string) => a.trim().toLowerCase();

/** A live honour, already worded by the screen. */
export type HonourRow = { kind: string; alias: string; avatar?: string | null; label: string; value: string; art: IllustrationName };

function Count({ n }: { n: string }) {
  const { colors } = useTheme();
  return <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{n}</Text>;
}

type Cell = { key: string; value: string; label: string; a11y: string };

/** 2×2 figures on hairlines (the same voice as the week's columns above): no boxes. */
function BriefGrid({ cells }: { cells: Cell[] }) {
  const { colors } = useTheme();
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));
  return (
    <View testID="school-brief">
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', paddingVertical: 12,
          borderTopWidth: r === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          {[0, 1].map((c) => {
            const cell = row[c];
            return (
              <View key={c} testID={cell ? `school-brief-${cell.key}` : undefined} accessible={!!cell} accessibilityLabel={cell?.a11y}
                style={{ flex: 1, minWidth: 0, paddingLeft: c === 0 ? 0 : 20, borderLeftWidth: c === 0 ? 0 : StyleSheet.hairlineWidth, borderLeftColor: colors.border }}>
                {cell ? (
                  <>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] }}>{cell.value}</Text>
                    <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{cell.label}</Text>
                  </>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

type Row = { key: string; tile: React.ReactNode; title: string; subtitle?: string; value?: React.ReactNode; a11y?: string; testID: string };

function RowList({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <PackRow key={r.key} testID={r.testID} tile={r.tile} title={r.title} subtitle={r.subtitle} value={r.value}
          accessibilityLabel={r.a11y} last={i === rows.length - 1} />
      ))}
    </>
  );
}

/** Nothing worth a section: the screen then shows its own one-action empty state. */
export function statsSectionsEmpty(p: { view: SchoolStatsView | null; honours?: HonourRow[]; records?: SchoolRecord[]; nearby?: NearbySchool[] }): boolean {
  return !p.view && !(p.honours ?? []).length && !(p.records ?? []).length && !(p.nearby ?? []).length;
}

export default function SchoolStatsSections({ view, honours = [], records = [], nearby = [], onHideMe, t, lang = 'fr' }: {
  view: SchoolStatsView | null;
  /** Live honours of the week (open page only). */
  honours?: HonourRow[];
  records?: SchoolRecord[];
  nearby?: NearbySchool[];
  onHideMe?: () => void;
  t: T;
  lang?: 'fr' | 'ht';
}) {
  const { colors } = useTheme();
  if (statsSectionsEmpty({ view, honours, records, nearby })) return null;
  const period = view ? periodLabel(view.period, lang) : null;

  // ── Les meilleurs de l'école: one list, nobody twice. ──
  const honourBy = new Map<string, HonourRow[]>();
  for (const h of honours) honourBy.set(aliasKey(h.alias), [...(honourBy.get(aliasKey(h.alias)) ?? []), h]);
  const streakLine = (s: { streak: number; records: number }) => [
    s.streak > 1 ? t(`${s.streak} j de suite`, `${s.streak} jou swit`) : null,
    s.records > 0 ? t(`${s.records} record${s.records > 1 ? 's' : ''}`, `${s.records} rekò`) : null,
  ].filter(Boolean).join(' / ');
  const top = view?.top ?? [];
  const inTop = new Set(top.map((s) => aliasKey(s.alias)));
  const bestRows: Row[] = top.map((s) => {
    const hs = honourBy.get(aliasKey(s.alias)) ?? [];
    // One line: an honour replaces the streak (it says more), records stay.
    const sub = hs.length
      ? [...hs.map((h) => h.label), s.records > 0 ? t(`${s.records} record${s.records > 1 ? 's' : ''}`, `${s.records} rekò`) : null].filter(Boolean).join(' / ')
      : streakLine(s);
    return {
      key: `top-${s.tag || s.place}`, testID: `school-top-${s.place}`,
      tile: (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PlaceDisc place={s.place} />
          <Avatar name={s.alias} seed={s.tag || s.alias} config={s.avatar ?? null} size={36} />
        </View>
      ),
      title: s.mine ? `${s.alias} ${t('(toi)', '(ou)')}` : s.alias,
      subtitle: sub || undefined,
      value: <Count n={`${nf(s.xpWeek)} XP`} />,
      a11y: `${rankWord(s.place, t)}, ${s.alias}, ${nf(s.xpWeek)} XP${sub ? `, ${sub}` : ''}`,
    };
  });
  const seenHonour = new Set<string>();
  for (const h of honours) {
    const k = aliasKey(h.alias);
    if (inTop.has(k) || seenHonour.has(k)) continue;
    seenHonour.add(k);
    const all = honourBy.get(k) ?? [h];
    bestRows.push({
      key: `honour-${h.kind}`, testID: `school-honour-${h.kind}`,
      tile: <IllustrationTile name={h.art} size={44} />,
      title: h.alias,
      subtitle: all.map((x) => `${x.label} / ${x.value}`).join(' / '),
      a11y: `${all.map((x) => x.label).join(', ')}, ${h.alias}, ${all.map((x) => x.value).join(', ')}`,
    });
  }

  // ── Lists: ≥ 2 rows keep their section, one row folds into "Aussi". ──
  const singles: Row[] = [];
  const subjectRows: Row[] = (view?.subjects ?? []).map((s) => ({ key: `sub-${s.key}`, testID: `school-subject-${s.key}`, tile: <SubjectTile subject={s.subjectName} size={44} />, title: s.label, subtitle: students(s.n, t) }));
  const gameRows: Row[] = (view?.games ?? []).map((g) => ({ key: `game-${g.key}`, testID: `school-game-${g.gameId}`, tile: <GameArt gameId={g.gameId} size={44} />, title: g.label, subtitle: players(g.n, t) }));
  const recordRows: Row[] = records.map((r) => {
    const g = GAMES.find((x) => x.id === r.gameId);
    const name = g ? (lang === 'ht' ? g.nameHt : g.name) : r.gameId;
    return { key: `rec-${r.gameId}`, testID: `school-record-${r.gameId}`, tile: <GameArt gameId={r.gameId} size={44} />, title: name,
      subtitle: t(`Record de ${r.holder}${r.isMe ? ' (toi)' : ''} / ${nf(r.score)} pts`, `Rekò ${r.holder}${r.isMe ? ' (ou)' : ''} / ${nf(r.score)} pwen`),
      a11y: t(`${name}, record de ${r.holder}, ${r.score} points`, `${name}, rekò ${r.holder}, ${r.score} pwen`) };
  });
  const nearbyRows: Row[] = nearby.map((s, i) => ({ key: `near-${s.key}`, testID: `school-nearby-${i}`,
    tile: <View style={{ width: 44, alignItems: 'center' }}><SchoolCrest name={s.name} size={40} shape="heater" /></View>,
    title: s.name,
    subtitle: `${s.mine ? t('Ton école / ', 'Lekòl ou / ') : ''}${players(s.players, t)} / ${nf(s.xp)} XP`,
    value: <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: s.mine ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>,
    a11y: `${i + 1}, ${s.name}${s.mine ? t(', ton école', ', lekòl ou') : ''}, ${s.players}, ${nf(s.xp)} XP` }));
  const classes = view?.classes ?? [];
  const hasNs4Bar = classes.length >= 2 && classes.some((c) => c.key === 'NS4');
  const tournaments = view?.tournaments ?? [];

  const keep = (rows: Row[]) => { if (rows.length === 1) { singles.push(rows[0]); return []; } return rows; };
  const subjectsShown = keep(subjectRows);
  const gamesShown = keep(gameRows);
  const recordsShown = keep(recordRows);
  // Nearby: a lone "1, your school" row says nothing; utils/schoolInsights already returns ≥ 2 or none.
  const nearbyShown = nearbyRows.length >= 2 ? nearbyRows : [];
  if (classes.length === 1) {
    const c = classes[0];
    singles.push({ key: `class-${c.key}`, testID: `school-class-${c.key}`, tile: <IllustrationTile name={artFor('ecole.progression')} size={44} />, title: c.label, subtitle: students(c.n, t) });
  }

  // ── En bref: the closed week, 2×2. ──
  const cells: Cell[] = [];
  if (view) {
    cells.push({ key: 'active', value: nf(view.active), label: t('élèves actifs', 'elèv aktif'), a11y: t(`${view.active} élèves actifs${period ? `, ${period}` : ''}`, `${view.active} elèv aktif${period ? `, ${period}` : ''}`) });
    if (view.xp) cells.push({ key: 'xp', value: nf(view.xp), label: t('XP gagnés', 'XP genyen'), a11y: t(`${nf(view.xp)} XP gagnés`, `${nf(view.xp)} XP genyen`) });
    if (view.region) {
      cells.push({ key: 'region', value: `${rankWord(view.region.rank, t)} / ${view.region.of}`, label: t(`dans le département ${view.region.department}`, `nan depatman ${view.region.department}`),
        a11y: t(`${rankWord(view.region.rank, t)} sur ${view.region.of} écoles dans ${view.region.department}`, `${rankWord(view.region.rank, t)} sou ${view.region.of} lekòl nan ${view.region.department}`) });
    }
    if (view.bacPrep && !hasNs4Bar) cells.push({ key: 'bac', value: nf(view.bacPrep), label: t('préparent le Bac', 'ap prepare Bak la'), a11y: t(`${view.bacPrep} élèves préparent le Bac`, `${view.bacPrep} elèv ap prepare Bak la`) });
    if (tournaments.length === 1) {
      const x = tournaments[0];
      // "au tournoi Coupe Delmas", but never "au tournoi Tournoi de…".
      const named = /^(tournoi|tounwa)\b/i.test(x.label);
      const fr = named ? `au ${x.label}` : `au tournoi ${x.label}`;
      const ht = named ? `nan ${x.label}` : `nan tounwa ${x.label}`;
      cells.push({ key: 'tournament', value: nf(x.n), label: t(fr, ht), a11y: t(`${x.n} élèves ${fr}`, `${x.n} elèv ${ht}`) });
    }
    if (view.region?.active && cells.length < 4) cells.push({ key: 'dept', value: nf(view.region.active), label: t(`actifs dans le département`, 'aktif nan depatman an'), a11y: t(`${view.region.active} élèves actifs dans le département`, `${view.region.active} elèv aktif nan depatman an`) });
  }
  const brief = cells.slice(0, 4);
  const maxClass = Math.max(1, ...classes.map((c) => c.n));

  return (
    <View testID="school-stats-sections">
      {bestRows.length ? (
        <>
          <SectionTitle title={t('Les meilleurs de l’école', 'Pi bon nan lekòl la')} />
          <View testID="school-top"><RowList rows={bestRows} /></View>
          {view?.meListed && onHideMe ? (
            <Pressable testID="school-top-hide" onPress={() => { tapLight(); onHideMe(); }} accessibilityRole="button" hitSlop={8}
              accessibilityLabel={t('Me masquer de la liste des meilleurs de l’école', 'Kache m nan lis pi bon lekòl la')}
              style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.azure }}>{t('Me masquer', 'Kache m')}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {brief.length >= 2 ? (
        <>
          <SectionTitle title={t('En bref', 'An kout')} note={period} testID="school-brief-title" />
          <BriefGrid cells={brief} />
        </>
      ) : null}

      {subjectsShown.length ? (<><SectionTitle title={t('Ce qu’on étudie', 'Sa n ap etidye')} /><RowList rows={subjectsShown} /></>) : null}
      {gamesShown.length ? (<><SectionTitle title={t('Les jeux de l’école', 'Jwèt lekòl la')} /><RowList rows={gamesShown} /></>) : null}

      {classes.length >= 2 ? (
        <>
          <SectionTitle title={t('Par classe', 'Pa klas')} />
          <View testID="school-classes" style={{ gap: 12 }}>
            {classes.map((c) => (
              <View key={c.key} testID={`school-class-${c.key}`} accessible accessibilityLabel={`${c.label}, ${students(c.n, t)}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ width: 56, fontFamily: fonts.heading, fontSize: 15, color: colors.ink }}>{c.label}</Text>
                <PackBar value={Math.round((c.n / maxClass) * 100)} color={F.house} style={{ flex: 1 }} />
                <View style={{ minWidth: 32, alignItems: 'flex-end' }}><Count n={String(c.n)} /></View>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {tournaments.length >= 2 ? (
        <>
          <SectionTitle title={t('Tournois populaires', 'Tounwa popilè')} />
          <RowList rows={tournaments.map((x, i) => ({ key: `tour-${x.key}`, testID: `school-tournament-${i}`, tile: <IllustrationTile name={artFor('arene.tournoi')} size={44} />, title: x.label, subtitle: students(x.n, t) }))} />
        </>
      ) : null}

      {recordsShown.length ? (<><SectionTitle title={t('Records de l’école', 'Rekò lekòl la')} /><RowList rows={recordsShown} /></>) : null}
      {nearbyShown.length ? (<><SectionTitle title={t('Écoles près de toi', 'Lekòl toupre ou')} /><RowList rows={nearbyShown} /></>) : null}

      {singles.length ? (<><SectionTitle title={t('Aussi à l’école', 'Lòt bagay nan lekòl la')} /><RowList rows={singles} /></>) : null}
    </View>
  );
}
