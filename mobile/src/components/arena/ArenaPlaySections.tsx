/**
 * Arène › Jouer, the design pack's top half (05-arene, 2026-12-28), on real
 * data only:
 *
 *   À la une            the screen's one navy/gold focal card: the championship
 *                       when one is happening now (doors, live, results);
 *                       otherwise the Défi du jour in the same slot and shape
 *                       (R2 / Ted: one focal point, the pack's banner)
 *   Choisis ton défi    2×2 tinted tiles like the pack (card = the drawing's
 *                       pastel, 48pt art): Duel, Quiz express, Mode Histoire
 *                       (the pack's Survie slot), Inter-écoles (Compétitions)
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
import { ArrowRight, Timer } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useArenaHub, useNow } from '../../hooks/useArena';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { rankTeams, teamStandingFor, TEAM_SIZE } from '../../../../shared/leaderboardAgg';
import { groupDigits } from '../games/night';
import { hubEventCopy, formatEventDate } from './arenaHubCopy';
import { displaySchoolName } from './schoolName';
import { PackSectionTitle, PackRow, PackCard, Initials, PACK_HERO_RADIUS, PACK_CARD_RADIUS } from '../pack/PackKit';
import { metaLine } from '../bd';
import { QUICK_ROUND_SIZE } from '../../screens/arena/ArenaQuickScreen';
import { IllustrationTile, ILLUSTRATIONS, artFor, illustrationPalette, useIllustrationPalette, type IllustrationName, type IllustrationTone } from '../illustrations';
import { GameArt } from '../games/gameArt';
import arenaHaptics from './arenaHaptics';
import type { TriviaIntent } from '../../utils/triviaIntent';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

/** The Arène mood (handoff brief: navy / cobalt / gold), the one navy hero
 *  of the pack's 05-arene (refined handoff colours). Used on this block only. */
const HERO = { ground: '#192F5B', gold: '#E5B450', text: '#FFFFFF', soft: '#E0EAFF', track: 'rgba(255,255,255,0.22)' } as const;

/** Défi du jour (TriviaScreen's daily): 10 questions, +50 XP, resets at local midnight. */
export const DAILY_ROUND = 10;
export const DAILY_XP = 50;

/** "6 h 12" until local midnight (the daily round resets on the local date, streakService.todayStr). */
export function untilMidnight(now: Date): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

export type DailyState = { completedToday?: boolean; score?: number | null; total?: number | null; xpEarned?: number } | null;

export interface ArenaPlaySectionsProps {
  onStartTrivia: (intent?: TriviaIntent) => void;
  /** Switch the hub to Compétitions (the championship, tournois, Mode Histoire...). */
  onCompetitions: () => void;
  /** Switch the hub to Classements (national, or the school race). */
  onBoard: (scope: 'national' | 'school') => void;
  /** Today's Défi du jour (useTrivia daily) and its start. */
  daily?: DailyState;
  onStartDaily?: () => void;
}

/** The pack's mode tile (05-arene .mode): the card IS the drawing's pastel,
 *  48pt art on it, title (15 semibold) and one meta line. Same art per mode
 *  in both themes; dark mode takes the palette's dark tile. */
function ModeTile({ art, tone, title, meta, onPress, testID }: { art: IllustrationName; tone: IllustrationTone; title: string; meta: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  const pal = useIllustrationPalette(tone);
  return (
    <Pressable testID={testID} onPress={() => { arenaHaptics.choose(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${title}, ${meta}`} style={{ flex: 1, minWidth: 0 }}>
      {({ pressed }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, minHeight: 64, borderRadius: PACK_CARD_RADIUS, backgroundColor: pal.tile, opacity: pressed ? 0.7 : 1 }}>
          <IllustrationTile name={art} tone={tone} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{title}</Text>
            <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{meta}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** The navy/gold focal card (pack "À la une"): copy left, art right, one action. */
function FocalCard({ testID, kicker, title, meta, action, art, onPress, accessibilityLabel, footer }: {
  testID: string; kicker: string; title: string; meta?: React.ReactNode; action?: string; art: React.ReactNode;
  onPress?: () => void; accessibilityLabel: string; footer?: React.ReactNode;
}) {
  const body = (pressed: boolean) => (
    // R4 (Ted: the top cards are too big): ≤ 112pt. Title on one line, the
    // kicker folded into the single meta line (gold), trophy 60.
    <View style={{ paddingHorizontal: 16, paddingVertical: 14, borderRadius: PACK_HERO_RADIUS, backgroundColor: HERO.ground, overflow: 'hidden', opacity: pressed ? 0.85 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: HERO.text }}>{title}</Text>
          {meta || kicker ? (typeof meta === 'string' || !meta
            ? (
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: HERO.soft, marginTop: 4, fontVariant: ['tabular-nums'] }}>
                {kicker ? <Text style={{ fontFamily: fonts.medium, color: HERO.gold }}>{kicker}</Text> : null}
                {kicker && meta ? <Text style={{ opacity: 0.6 }}>{' / '}</Text> : null}
                {meta}
              </Text>
            )
            : meta) : null}
          {action ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: HERO.text }}>{action}</Text>
              <Icon as={ArrowRight} color={HERO.text} size="sm" />
            </View>
          ) : null}
        </View>
        {art}
      </View>
      {footer}
    </View>
  );
  if (!onPress) return <View testID={testID} accessible accessibilityLabel={accessibilityLabel}>{body(false)}</View>;
  return (
    <Pressable testID={testID} onPress={() => { arenaHaptics.choose(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/** The Défi / championship trophy on the navy card: the motif alone at 60pt (no disc, R4). */
function HeroTrophy() {
  const Art = ILLUSTRATIONS[artFor('arene.defiDuJour')];
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Art size={60} scheme="dark" bare /></View>;
}

const ordinal = (n: number, t: T) => t(n === 1 ? '1er' : `${n}e`, n === 1 ? '1ye' : `${n}yèm`);

export default function ArenaPlaySections({ onStartTrivia, onCompetitions, onBoard, daily, onStartDaily }: ArenaPlaySectionsProps) {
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

  // ── Défi du jour (the focal card when no championship is on) ─────────────
  const dDone = !!daily?.completedToday;
  const dTotal = dDone ? Math.max(1, Number(daily?.total) || DAILY_ROUND) : DAILY_ROUND;
  const dScore = dDone ? Math.max(0, Math.min(dTotal, Number(daily?.score) || 0)) : 0;
  const dXp = dDone ? Number(daily?.xpEarned) || 0 : DAILY_XP;
  const dLeft = untilMidnight(new Date(now));
  const dailyA11y = dDone
    ? t(`Défi du jour terminé : ${dScore} sur ${dTotal}. Nouveau défi dans ${dLeft}.`, `Defi jodi a fini : ${dScore} sou ${dTotal}. Nouvo defi nan ${dLeft}.`)
    : t(`Défi du jour. ${DAILY_ROUND} questions, plus ${DAILY_XP} XP. Encore ${dLeft}.`, `Defi jodi a. ${DAILY_ROUND} kesyon, plis ${DAILY_XP} XP. Rete ${dLeft}.`);
  const dailyMeta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
      {dXp > 0 ? (
        <>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: HERO.gold, fontVariant: ['tabular-nums'] }}>{`+${dXp} XP`}</Text>
          <Text style={{ fontSize: 13, color: HERO.soft, opacity: 0.6 }}>/</Text>
        </>
      ) : null}
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: HERO.soft, fontVariant: ['tabular-nums'] }}>
        {dDone ? `${dScore}/${dTotal}` : t(`${DAILY_ROUND} questions`, `${DAILY_ROUND} kesyon`)}
      </Text>
      <Text style={{ fontSize: 13, color: HERO.soft, opacity: 0.6 }}>/</Text>
      <Icon as={Timer} color={HERO.soft} size="xs" />
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: HERO.soft, fontVariant: ['tabular-nums'] }}>{dLeft}</Text>
    </View>
  );
  const dailyCard = daily !== undefined ? (
    <FocalCard
      testID="daily-hero"
      // The +XP sits at the head of the one meta line (R4); none when done with no XP.
      kicker=""
      title={dDone ? t('Défi du jour terminé', 'Defi jodi a fini') : t('Défi du jour', 'Defi jodi a')}
      meta={dailyMeta}
      action={dDone ? undefined : t('Jouer', 'Jwe')}
      // The gold trophy straight on navy at 72pt, no disc behind it (R3).
      art={<HeroTrophy />}
      onPress={dDone || !onStartDaily ? undefined : onStartDaily}
      accessibilityLabel={dailyA11y}
      // Segments only once the round has a score (R2: no empty 0/10 stripe).
      footer={dDone && dScore > 0 ? (
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 10 }}>
          {Array.from({ length: dTotal }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < dScore ? HERO.gold : HERO.track }} />
          ))}
        </View>
      ) : null}
    />
  ) : null;
  // With a championship on, the daily keeps a quiet row under the défis.
  const dailyRow = daily !== undefined && hero ? (
    <PackRow testID="daily-row" tile={<GameArt gameId="daily" size={44} />}
      title={dDone ? t('Défi du jour terminé', 'Defi jodi a fini') : t('Défi du jour', 'Defi jodi a')}
      subtitle={metaLine(dDone ? `${dScore}/${dTotal}` : t(`${DAILY_ROUND} questions`, `${DAILY_ROUND} kesyon`), dLeft, dXp > 0 ? `+${dXp} XP` : '')}
      onPress={dDone || !onStartDaily ? undefined : onStartDaily} accessibilityLabel={dailyA11y} last />
  ) : null;

  const podium = (entries as any[]).slice(0, 3);
  const myRank = myEntry ? Number((myEntry as any).rank) : null;

  return (
    <View>
      {hero && tour && copy ? (
        <>
          <PackSectionTitle title={t('À la une', 'Alaune')} first />
          <FocalCard testID="arena-hero" kicker={t('Compétition nationale', 'Konpetisyon nasyonal')} title={tour.title}
            meta={heroMeta || undefined} action={copy.action} onPress={openEvent}
            art={<HeroTrophy />}
            accessibilityLabel={[tour.title, heroMeta, copy.action].filter(Boolean).join(', ')} />
        </>
      ) : dailyCard ? (
        <>
          <PackSectionTitle title={t('À la une', 'Alaune')} first />
          {dailyCard}
        </>
      ) : null}

      <PackSectionTitle title={t('Choisis ton défi', 'Chwazi defi ou')} first={!hero && !dailyCard} />
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <ModeTile testID="mode-duel" art={artFor('arene.duel')} tone="physics" title="Duel" meta={t('1 contre 1', '1 kont 1')} onPress={() => onStartTrivia('challenge')} />
          <ModeTile testID="mode-quick" art={artFor('arene.quizExpress')} tone="physics" title={t('Quiz express', 'Quiz rapid')} meta={t(`${QUICK_ROUND_SIZE} questions`, `${QUICK_ROUND_SIZE} kesyon`)} onPress={() => navigation.navigate('ArenaQuick')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <ModeTile testID="mode-story" art={artFor('arene.modeHistoire')} tone="forest" title={t('Mode Histoire', 'Mòd Istwa')} meta={t('Niveau par niveau', 'Nivo pa nivo')} onPress={() => navigation.navigate('ArenaStory')} />
          <ModeTile testID="mode-schools" art={artFor('arene.interEcoles')} tone="gold" title={t('Inter-écoles', 'Ant lekòl')} meta={t('Joue en équipe', 'Jwe an ekip')} onPress={onCompetitions} />
        </View>
      </View>
      {dailyRow ? <View style={{ marginTop: 8 }}>{dailyRow}</View> : null}

      {schoolName ? (
        <>
          <PackSectionTitle title={t('Ton école dans l’Arène', 'Lekòl ou nan Arèn nan')} />
          <PackRow
            testID="arena-school-row"
            art={artFor('arene.ecole')}
            title={displaySchoolName(schoolName)}
            // Real counts only (R3): players this week, or how many it still needs.
            subtitle={mine?.qualified
              ? t(`${mine.members} joueur${mine.members > 1 ? 's' : ''} cette semaine`, `${mine.members} jwè semèn sa a`)
              : t(`${mine?.members ?? 0}/${TEAM_SIZE} joueurs pour être classée`, `${mine?.members ?? 0}/${TEAM_SIZE} jwè pou l klase`)}
            value={mine?.qualified && mine.rank > 0 ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.ink, fontVariant: ['tabular-nums'] }}>{ordinal(mine.rank, t)}</Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{t(`sur ${qualified}`, `sou ${qualified}`)}</Text>
              </View>
            ) : undefined}
            onPress={() => onBoard('school')}
            accessibilityLabel={[displaySchoolName(schoolName), mine?.qualified ? '' : t(`${mine?.members ?? 0} joueurs sur ${TEAM_SIZE} pour être classée`, `${mine?.members ?? 0} jwè sou ${TEAM_SIZE} pou l klase`), mine?.qualified && mine.rank > 0 ? t(`${ordinal(mine.rank, t)} sur ${qualified}`, `${ordinal(mine.rank, t)} sou ${qualified}`) : ''].filter(Boolean).join(', ')}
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
          <PackRow testID="arena-upcoming" art={artFor('arene.tournoi')} title={tour.title}
            subtitle={metaLine(formatEventDate(tour.startsAt, isCreole), copy?.countdown ?? '') || undefined}
            onPress={openEvent} last />
        </>
      ) : null}
    </View>
  );
}
