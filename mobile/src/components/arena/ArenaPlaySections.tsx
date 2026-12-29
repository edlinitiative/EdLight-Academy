/**
 * Arène › Jouer, the design pack's top half (05-arene, 2026-12-28), on real
 * data only:
 *
 *   À la une            the screen's one navy hero: the championship when one
 *                       is happening now (doors, live, results); hidden otherwise
 *   Choisis ton défi    2×2: Duel, Quiz express (Partie rapide), Mode
 *                       Histoire, Inter-écoles (Compétitions)
 *   Ton école dans l'Arène  the school's real rank among qualified schools
 *                       (no row without a school; no rank while it forms)
 *   Le podium           the week's top three (aliases, initials circles) and
 *                       the student's own row when on the board
 *   Prochainement       the next championship open for registration, or hidden
 *
 * No invented events, schools, counts or ranks (same sources as
 * ArenaHubPanel: useArenaHub, the weekly board and the school collectives).
 */
import React, { useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowRight } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useArenaHub, useNow } from '../../hooks/useArena';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { rankTeams, teamStandingFor } from '../../../../shared/leaderboardAgg';
import { groupDigits } from '../games/night';
import { hubEventCopy, formatEventDate } from './arenaHubCopy';
import { displaySchoolName } from './schoolName';
import { PackSectionTitle, PackRow, PackCard, Initials, PACK_ROW_ART } from '../pack/PackKit';
import { metaLine } from '../bd';
import { QUICK_ROUND_SIZE } from '../../screens/arena/ArenaQuickScreen';
import { IllustrationTile, illustrationPalette, type IllustrationName } from '../illustrations';
import arenaHaptics from './arenaHaptics';
import type { TriviaIntent } from '../../utils/triviaIntent';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

/** The Arène mood (handoff brief: navy / cobalt / gold), the one navy hero
 *  of the pack's 05-arene (refined handoff colours). Used on this block only. */
const HERO = { ground: '#192F5B', gold: '#E5B450', text: '#FFFFFF', soft: '#E0EAFF' } as const;

export interface ArenaPlaySectionsProps {
  onStartTrivia: (intent?: TriviaIntent) => void;
  /** Switch the hub to Compétitions (the championship, tournois, Mode Histoire...). */
  onCompetitions: () => void;
  /** Switch the hub to Classements (national, or the school race). */
  onBoard: (scope: 'national' | 'school') => void;
}

/** The pack's mode tile: a neutral card, the drawing on its own pastel (one
 *  art per mode in both themes), title, one meta line. */
function ModeTile({ art, title, meta, onPress, testID }: { art: IllustrationName; title: string; meta: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} onPress={() => { arenaHaptics.choose(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${title}, ${meta}`} style={{ flex: 1, minWidth: 0 }}>
      {({ pressed }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, minHeight: 60, borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }}>
          <IllustrationTile name={art} size={PACK_ROW_ART} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{title}</Text>
            <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const ordinal = (n: number, t: T) => t(n === 1 ? '1er' : `${n}e`, n === 1 ? '1ye' : `${n}yèm`);

export default function ArenaPlaySections({ onStartTrivia, onCompetitions, onBoard }: ArenaPlaySectionsProps) {
  const navigation = useNavigation<any>();
  const { colors, isDark } = useTheme();
  const scheme = isDark ? 'dark' : 'light';
  const isCreole = useStore((s) => s.language) === 'ht';
  const t: T = (fr, ht) => (isCreole ? ht : fr);

  const hub = useArenaHub();
  const now = useNow(30000);
  const { profile } = useTrivia();
  const { groups } = useCollectives('school', 'week');
  const { myEntry, entries, showingLastWeek } = useLeaderboard(25, 'week');
  const schoolName: string | null = ((profile?.leaderboard as any)?.school || (myEntry as any)?.school || null) as string | null;
  const standings = useMemo(() => rankTeams(groups ?? []), [groups]);
  const mine = useMemo(() => teamStandingFor(standings, schoolName), [standings, schoolName]);
  const qualified = standings.filter((s) => s.qualified).length;

  // ── À la une / Prochainement: the one real championship ──────────────────
  const p = hub.primary;
  const tour = p.kind === 'none' ? null : p.tournament;
  const upcoming = !!tour && p.kind === 'open' && tour.state === 'registration';
  const hero = !!tour && !upcoming;
  const copy = tour && p.kind !== 'none' ? hubEventCopy(p.kind, tour, now, t) : null;
  const openEvent = () => {
    if (!tour) return;
    arenaHaptics.choose();
    if (p.kind === 'rejoin') navigation.navigate(tour.state === 'live' ? 'ArenaLive' : 'ArenaDoors', { tournamentId: tour.id });
    else if (p.kind === 'results') navigation.navigate('ArenaResult', { tournamentId: tour.id });
    else if (p.kind === 'watch') navigation.navigate('ArenaWatch', { tournamentId: tour.id });
    else navigation.navigate('ArenaLobby', { tournamentId: tour.id });
  };
  const heroMeta = tour ? metaLine(
    tour.counts?.schools > 0 ? t(`${tour.counts.schools} écoles`, `${tour.counts.schools} lekòl`) : '',
    copy?.countdown ?? '',
  ) : '';

  const podium = (entries as any[]).slice(0, 3);
  const myRank = myEntry ? Number((myEntry as any).rank) : null;

  return (
    <View>
      {hero && tour && copy ? (
        <>
          <PackSectionTitle title={t('À la une', 'Alaune')} first />
          <Pressable testID="arena-hero" onPress={openEvent} accessibilityRole="button" accessibilityLabel={[tour.title, heroMeta, copy.action].filter(Boolean).join(', ')}>
            {({ pressed }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 132, padding: 16, borderRadius: CORNER, backgroundColor: HERO.ground, overflow: 'hidden', opacity: pressed ? 0.85 : 1 }}>
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: HERO.gold }}>{t('Compétition nationale', 'Konpetisyon nasyonal')}</Text>
                  <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: HERO.text, marginTop: 4 }}>{tour.title}</Text>
                  {heroMeta ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: HERO.soft, marginTop: 4, fontVariant: ['tabular-nums'] }}>{heroMeta}</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: HERO.text }}>{copy.action}</Text>
                    <Icon as={ArrowRight} color={HERO.text} size="sm" />
                  </View>
                </View>
                <IllustrationTile name="arena" size={96} scheme="dark" />
              </View>
            )}
          </Pressable>
        </>
      ) : null}

      <PackSectionTitle title={t('Choisis ton défi', 'Chwazi defi ou')} first={!hero} />
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <ModeTile testID="mode-duel" art="duel" title="Duel" meta={t('1 contre 1', '1 kont 1')} onPress={() => onStartTrivia('challenge')} />
          <ModeTile testID="mode-quick" art="quiz" title={t('Quiz express', 'Quiz rapid')} meta={t(`${QUICK_ROUND_SIZE} questions`, `${QUICK_ROUND_SIZE} kesyon`)} onPress={() => navigation.navigate('ArenaQuick')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <ModeTile testID="mode-story" art="mountain" title={t('Mode Histoire', 'Mòd Istwa')} meta={t('Niveau par niveau', 'Nivo pa nivo')} onPress={() => navigation.navigate('ArenaStory')} />
          <ModeTile testID="mode-schools" art="interschool" title={t('Inter-écoles', 'Ant lekòl')} meta={t('Joue en équipe', 'Jwe an ekip')} onPress={onCompetitions} />
        </View>
      </View>

      {schoolName ? (
        <>
          <PackSectionTitle title={t('Ton école dans l’Arène', 'Lekòl ou nan Arèn nan')} />
          <PackRow
            testID="arena-school-row"
            art="school"
            title={displaySchoolName(schoolName)}
            subtitle={mine?.qualified ? t('Classement interscolaire', 'Klasman ant lekòl')
              : mine && mine.needed > 0 ? t(`Encore ${mine.needed} joueur${mine.needed > 1 ? 's' : ''} pour être classée`, `Ankò ${mine.needed} jwè pou l klase`)
                : t('Classement interscolaire', 'Klasman ant lekòl')}
            value={mine?.qualified && mine.rank > 0 ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] }}>{ordinal(mine.rank, t)}</Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{t(`sur ${qualified}`, `sou ${qualified}`)}</Text>
              </View>
            ) : undefined}
            onPress={() => onBoard('school')}
            accessibilityLabel={[displaySchoolName(schoolName), mine?.qualified && mine.rank > 0 ? t(`${ordinal(mine.rank, t)} sur ${qualified}`, `${ordinal(mine.rank, t)} sou ${qualified}`) : ''].filter(Boolean).join(', ')}
            last
          />
        </>
      ) : null}

      {podium.length >= 3 ? (
        <>
          <PackSectionTitle title={showingLastWeek ? t('Le podium, semaine dernière', 'Podyòm, semèn pase') : t('Le podium', 'Podyòm nan')}
            action={t('Classement', 'Klasman')} onAction={() => onBoard('national')} />
          <View testID="arena-podium" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            {[podium[1], podium[0], podium[2]].map((e: any, i) => {
              const place = i === 1 ? 1 : i === 0 ? 2 : 3;
              const tone = place === 1 ? 'economics' : place === 2 ? 'general' : 'history';
              const pal = illustrationPalette(tone, scheme);
              const alias = String(e?.displayName ?? '');
              return (
                <View key={e?.id ?? place} accessible accessibilityLabel={t(`${place === 1 ? '1er' : `${place}e`}, ${alias}, ${e?.xp ?? 0} XP`, `${place}, ${alias}, ${e?.xp ?? 0} XP`)} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
                  <Initials name={alias} size={place === 1 ? 40 : 34} tint={pal.tile} ink={pal.deep} />
                  <Text numberOfLines={1} style={{ marginTop: 6, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink }}>{alias}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${groupDigits(Number(e?.xp) || 0)} XP`}</Text>
                  <View style={{ alignSelf: 'stretch', height: place === 1 ? 64 : place === 2 ? 44 : 30, marginTop: 6, borderRadius: CORNER, backgroundColor: pal.tile, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: colors.ink }}>{place}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          {myEntry && myRank ? (
            <PackCard testID="arena-my-rank" style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{ordinal(myRank, t)}</Text>
              <Text style={{ flex: 1, marginLeft: 12, fontFamily: fonts.heading, fontSize: 15, color: colors.ink }}>{t('Toi', 'Ou')}</Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{`${groupDigits(Number((myEntry as any).xp) || 0)} XP`}</Text>
            </PackCard>
          ) : null}
        </>
      ) : null}

      {upcoming && tour ? (
        <>
          <PackSectionTitle title={t('Prochainement', 'Byento')} action={t('Calendrier', 'Kalandriye')} onAction={onCompetitions} />
          <PackRow testID="arena-upcoming" art="interschool" title={tour.title}
            subtitle={metaLine(formatEventDate(tour.startsAt, isCreole), copy?.countdown ?? '') || undefined}
            onPress={openEvent} last />
        </>
      ) : null}
    </View>
  );
}
