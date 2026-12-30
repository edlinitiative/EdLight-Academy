/**
 * Mon école: what the school's students do, from the public nightly
 * aggregate (shared/schoolStats, utils/schoolStatsView). Each section only
 * when it has data; every count already passed the ≥ 5 students rule.
 *
 *   Ce qu'on étudie           subjects studied this week, by students
 *   Les jeux de l'école       games the school plays, by players
 *   Par classe                active students per class (bars)
 *   Préparent le Bac          NS IV students active this week
 *   Tournois populaires       public tournaments the school joined
 *   Les meilleurs de l'école  top 5 aliases with medals, "Me masquer" for the viewer
 *   Dans la région            the school's place in its department
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { PackRow, PackBar } from '../pack/PackKit';
import SectionTitle from '../ui/SectionTitle';
import Avatar from '../ui/Avatar';
import { SubjectTile, artFor } from '../illustrations';
import { GameArt } from '../games/gameArt';
import { PlaceDisc } from '../leaderboard/BoardCategories';
import { tapLight } from '../../utils/haptics';
import { SCHOOL_FOREST as F } from './SchoolHero';
import type { SchoolStatsView } from '../../utils/schoolStatsView';

type T = (fr: string, ht: string) => string;
const nf = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const students = (n: number, t: T) => t(`${n} élève${n > 1 ? 's' : ''}`, `${n} elèv`);
const players = (n: number, t: T) => t(`${n} joueur${n > 1 ? 's' : ''}`, `${n} jwè`);
const rankWord = (r: number, t: T) => (r === 1 ? t('1re', '1ye') : t(`${r}e`, `${r}yèm`));

function Count({ n }: { n: string }) {
  const { colors } = useTheme();
  return <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{n}</Text>;
}

export default function SchoolStatsSections({ view, onHideMe, t }: {
  view: SchoolStatsView | null;
  onHideMe?: () => void;
  t: T;
}) {
  const { colors } = useTheme();
  if (!view) return null;
  const maxClass = Math.max(1, ...view.classes.map((c) => c.n));
  const streakLine = (s: { streak: number; records: number }) => [
    s.streak > 1 ? t(`${s.streak} jours de suite`, `${s.streak} jou youn dèyè lòt`) : null,
    s.records > 0 ? t(`${s.records} record${s.records > 1 ? 's' : ''}`, `${s.records} rekò`) : null,
  ].filter(Boolean).join(' / ');

  return (
    <View testID="school-stats-sections">
      {view.top.length ? (
        <>
          <SectionTitle title={t('Les meilleurs de l’école', 'Pi bon nan lekòl la')} />
          <View testID="school-top">
            {view.top.map((s, i) => {
              const sub = streakLine(s);
              return (
                <PackRow key={s.tag || i} testID={`school-top-${s.place}`}
                  tile={(
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <PlaceDisc place={s.place} />
                      <Avatar name={s.alias} seed={s.tag || s.alias} config={s.avatar ?? null} size={36} />
                    </View>
                  )}
                  title={s.mine ? `${s.alias} ${t('(toi)', '(ou)')}` : s.alias}
                  subtitle={sub || undefined}
                  value={<Count n={`${nf(s.xpWeek)} XP`} />}
                  last={i === view.top.length - 1}
                  accessibilityLabel={t(`${rankWord(s.place, t)}, ${s.alias}, ${nf(s.xpWeek)} XP cette semaine${sub ? `, ${sub}` : ''}`, `${rankWord(s.place, t)}, ${s.alias}, ${nf(s.xpWeek)} XP semèn sa a${sub ? `, ${sub}` : ''}`)} />
              );
            })}
          </View>
          {view.meListed && onHideMe ? (
            <Pressable testID="school-top-hide" onPress={() => { tapLight(); onHideMe(); }} accessibilityRole="button" hitSlop={8}
              accessibilityLabel={t('Me masquer de la liste des meilleurs de l’école', 'Kache m nan lis pi bon lekòl la')}
              style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.azure }}>{t('Me masquer', 'Kache m')}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {view.subjects.length ? (
        <>
          <SectionTitle title={t('Ce qu’on étudie', 'Sa n ap etidye')} />
          {view.subjects.map((s, i) => (
            <PackRow key={s.key} testID={`school-subject-${s.key}`} tile={<SubjectTile subject={s.subjectName} size={44} />}
              title={s.label} subtitle={t(`${students(s.n, t)} cette semaine`, `${students(s.n, t)} semèn sa a`)} last={i === view.subjects.length - 1} />
          ))}
        </>
      ) : null}

      {view.games.length ? (
        <>
          <SectionTitle title={t('Les jeux de l’école', 'Jwèt lekòl la')} />
          {view.games.map((g, i) => (
            <PackRow key={g.key} testID={`school-game-${g.gameId}`} tile={<GameArt gameId={g.gameId} size={44} />}
              title={g.label} subtitle={players(g.n, t)} last={i === view.games.length - 1} />
          ))}
        </>
      ) : null}

      {view.classes.length ? (
        <>
          <SectionTitle title={t('Par classe', 'Pa klas')} />
          <View testID="school-classes" style={{ gap: 12 }}>
            {view.classes.map((c) => (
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

      {view.bacPrep ? (
        <>
          <SectionTitle title={t('Préparent le Bac', 'Ap prepare Bak la')} />
          <PackRow testID="school-bac" art={artFor('examens.bac')} title={t(`${students(view.bacPrep, t)} en NS IV`, `${students(view.bacPrep, t)} nan NS IV`)}
            subtitle={t('Actifs cette semaine', 'Aktif semèn sa a')} last />
        </>
      ) : null}

      {view.tournaments.length ? (
        <>
          <SectionTitle title={t('Tournois populaires', 'Tounwa popilè')} />
          {view.tournaments.map((x, i) => (
            <PackRow key={x.key} testID={`school-tournament-${i}`} art={artFor('arene.tournoi')} title={x.label}
              subtitle={t(`${students(x.n, t)} de l’école`, `${students(x.n, t)} nan lekòl la`)} last={i === view.tournaments.length - 1} />
          ))}
        </>
      ) : null}

      {view.region ? (
        <>
          <SectionTitle title={t('Dans la région', 'Nan rejyon an')} />
          <PackRow testID="school-region" art={artFor('arene.interEcoles')}
            title={t(`${rankWord(view.region.rank, t)} sur ${view.region.of} dans ${view.region.department}`, `${rankWord(view.region.rank, t)} sou ${view.region.of} nan ${view.region.department}`)}
            subtitle={view.region.active ? t(`${nf(view.region.active)} élèves actifs dans le département`, `${nf(view.region.active)} elèv aktif nan depatman an`) : undefined}
            last />
        </>
      ) : null}
    </View>
  );
}
