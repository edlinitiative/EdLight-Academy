/**
 * Arène › Compétitions (Ted 2026-12-29: "i dont like it" → the Stitch
 * direction he approved: variant 2 "navy band" + variant 3's season track,
 * "make the design premium").
 *
 *   band        the navy (#142440) continues from the hub's header and
 *               segment control into one focal block: the championship when
 *               there is one (title, "N écoles / encore N jours", the gold
 *               action, our gold trophy) with its real stages as a thin
 *               cobalt track and gold milestone dots; otherwise the last
 *               results; otherwise Tournoi privé. Never empty.
 *   rail        "Tes compétitions": compact tiles (≤ 100pt) with our art —
 *               Tournoi privé, Mode Histoire (real stages "12/40"), Défier un
 *               ami (+20 XP), Mon activité.
 *   league      "Ton école" + "Écoles en formation" as one card: your school
 *               (crest, schoolStatus wording, cobalt bar), then the forming
 *               schools with "2/5 joueurs" and thin bars, "Tout voir".
 *   live        the record holder (or this week's players) after a gently
 *               pulsing green dot.
 *
 * Real data only (useArenaHub, the weekly school collectives, the board,
 * Mode Histoire progress, game records); a block with no data is hidden.
 * Motion: the band's content fades/slides in once, the rail staggers 40ms,
 * bars fill on mount, the live dot pulses — all off under Reduce Motion.
 */
import React, { useEffect, useMemo } from 'react';
import { ScrollView, Text, View, StyleSheet } from 'react-native';
import PressableScale from '../ui/PressableScale';
import { useNavigation } from '@react-navigation/native';
import Animated, { FadeInDown, FadeInRight, useSharedValue, useAnimatedStyle, withDelay, withTiming, withRepeat, withSequence, cancelAnimation } from 'react-native-reanimated';
import { ChevronRight } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useArenaHub, useNow } from '../../hooks/useArena';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { useStoryProgress } from '../../hooks/useStoryProgress';
import { normalizeName, rankTeams, TEAM_SIZE, type TeamStanding } from '../../../../shared/leaderboardAgg';
import { DUEL_SECONDS_PER_QUESTION, DUEL_WIN_XP } from '../../../../shared/arena/rival';
import { STAGES_PER_CHAPTER, STORY_CHAPTERS } from '../../../../shared/arenaStory';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { duration, easing } from '../../theme/motion';
import { useReduceMotion } from '../../utils/motion';
import { schoolStatus, schoolStatusText } from '../../utils/schoolPage';
import { getGameRecords } from '../../services/leaderboardService';
import { GAMES } from '../../data/games';
import { GameArt, GAME_ART } from '../games/gameArt';
import { useIllustrationPalette } from '../illustrations/palette';
import Svg, { Circle } from 'react-native-svg';
import { ILLUSTRATIONS, artFor } from '../illustrations';
import { GAME_MOTIFS } from '../illustrations/GameArts';
import SectionTitle from '../ui/SectionTitle';
import Icon from '../ui/Icon';
import arenaHaptics from './arenaHaptics';
import { cabinetAction, type CabinetAction, type CabinetKey } from './arcadeCabinets';
import { hubEventCopy } from './arenaHubCopy';
import SchoolCrest from './art/crest/SchoolCrest';
import { displaySchoolName } from './schoolName';

type T = (fr: string, ht: string) => string;

/** The Arène mood (handoff): navy band, cobalt track, gold accents, lavender soft text. */
export const BAND = {
  navy: '#142440',
  block: 'rgba(255,255,255,0.06)',
  blockLine: 'rgba(255,255,255,0.10)',
  glow: '#22375E', // the trophy's disc: a lighter navy
  text: '#FFFFFF',
  cream: 'rgba(244,236,218,0.78)', // meta on the band
  soft: '#C9D3F0', // lavender
  gold: '#E5B450',
  cobalt: '#3D7BF2',
  track: 'rgba(255,255,255,0.16)',
} as const;

const SIDE = 20;
const BOARD_PAGE = 50;
const DUEL_ROUND = 10;
const STAGES_TOTAL = STORY_CHAPTERS.length * STAGES_PER_CHAPTER;
const FORMING_MAX = 3;
const RAIL_W = 132;
const RAIL_H = 132;

/** "encore 3 jours" / "encore 5 h" / "encore 12 min" until `ms`, or null when past. */
export function timeLeftLabel(ms: number, now: number, t: T): string | null {
  const left = ms - now;
  if (!ms || left <= 0) return null;
  const days = Math.floor(left / 86400000);
  if (days >= 1) return t(`encore ${days} jour${days > 1 ? 's' : ''}`, `rete ${days} jou`);
  const hours = Math.floor(left / 3600000);
  if (hours >= 1) return t(`encore ${hours} h`, `rete ${hours} è`);
  return t(`encore ${Math.max(1, Math.floor(left / 60000))} min`, `rete ${Math.max(1, Math.floor(left / 60000))} min`);
}

/** The championship's real stages, in order, and which one it is in now. */
export function seasonStages(state: string, t: T): { labels: string[]; current: number } {
  const labels = [t('Inscriptions', 'Enskripsyon'), t('Portes', 'Pòt'), t('Direct', 'Dirèk'), t('Résultats', 'Rezilta')];
  const current = state === 'registration' ? 0 : state === 'doors' ? 1 : state === 'live' ? 2 : 3;
  return { labels, current };
}

export interface ArenaCompetitionsProps {
  onPractice: () => void;
  onDuel: () => void;
  onMiniGames: () => void;
  /** Open the Classements segment on the school board ("Tout voir"). */
  onOpenBoard?: (scope: 'school') => void;
  onScroll?: (e: { nativeEvent: { contentOffset: { y: number } } }) => void;
  /** Bottom padding (clears the host's tab bar). */
  paddingBottom?: number;
}

export default function ArenaCompetitions({ onPractice, onDuel, onMiniGames, onOpenBoard, onScroll, paddingBottom = 120 }: ArenaCompetitionsProps) {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const signedIn = !!user?.uid;

  const hub = useArenaHub();
  const now = useNow(30000);
  const { profile } = useTrivia();
  const { progress } = useStoryProgress();
  const { groups: weekGroups } = useCollectives('school', 'week');
  const { entries, myEntry } = useLeaderboard(BOARD_PAGE, 'week');

  const mySchool: string | null = signedIn
    ? (((profile?.leaderboard as any)?.school || (myEntry as any)?.school || null) as string | null)
    : null;
  const myKey = mySchool ? normalizeName(mySchool) : null;
  const status = useMemo(() => schoolStatus(weekGroups, mySchool), [weekGroups, mySchool]);
  const forming = useMemo(
    () => rankTeams(weekGroups ?? []).filter((s) => !s.qualified && s.key !== myKey && s.members > 0),
    [weekGroups, myKey],
  );

  const run = (action: CabinetAction) => {
    arenaHaptics.choose();
    if (action.kind === 'practice') onPractice();
    else if (action.kind === 'duel') onDuel();
    else if (action.kind === 'mini') onMiniGames();
    else navigation.navigate(action.screen, action.params);
  };
  const open = (key: CabinetKey) => run(cabinetAction(key, hub.primary));

  // ── The focal: the championship, else the last results, else Tournoi privé ──
  const p = hub.primary;
  const tour = p.kind !== 'none' ? p.tournament : null;
  const copy = tour && p.kind !== 'none' ? hubEventCopy(p.kind, tour, now, t) : null;
  const schools = tour?.counts?.schools ?? 0;
  const when = tour
    ? p.kind === 'watch' || (p.kind === 'rejoin' && tour.state === 'live')
      ? t('En direct', 'An dirèk')
      : p.kind === 'results'
        ? t('Résultats', 'Rezilta')
        : timeLeftLabel(tour.state === 'doors' ? tour.startsAt : tour.doorsAt || tour.startsAt, now, t)
    : null;
  const focal = tour
    ? {
      testID: 'comp-focal-champ',
      title: tour.title || t('Championnat', 'Chanpyona'),
      meta: [schools > 0 ? t(`${schools} école${schools > 1 ? 's' : ''}`, `${schools} lekòl`) : '', when ?? ''].filter(Boolean).join(' / '),
      action: p.kind === 'open' ? t('Participer', 'Patisipe') : copy?.action ?? t('Ouvrir', 'Louvri'),
      live: p.kind === 'watch' || (p.kind === 'rejoin' && tour.state === 'live'),
      art: 'trophy' as const,
      stages: seasonStages(tour.state, t),
      onPress: () => open('champ'),
    }
    : hub.lastFinished
      ? {
        testID: 'comp-focal-results',
        title: hub.lastFinished.title || t('Championnat', 'Chanpyona'),
        meta: [
          hub.lastFinished.counts?.schools > 0 ? t(`${hub.lastFinished.counts.schools} écoles`, `${hub.lastFinished.counts.schools} lekòl`) : '',
          t('Terminé', 'Fini'),
        ].filter(Boolean).join(' / '),
        action: t('Voir les résultats', 'Wè rezilta yo'),
        live: false,
        art: 'trophy' as const,
        stages: null,
        onPress: () => run({ kind: 'navigate', screen: 'ArenaResult', params: { tournamentId: hub.lastFinished!.id } }),
      }
      : {
        testID: 'comp-focal-room',
        title: t('Tournoi privé', 'Tounwa prive'),
        meta: t('Ta classe / un code', 'Klas ou / yon kòd'),
        action: t('Créer ou rejoindre', 'Kreye oswa antre'),
        live: false,
        art: 'key' as const,
        stages: null,
        onPress: () => open('room'),
      };

  // ── Tes compétitions ─────────────────────────────────────────────────────
  const stagesDone = Object.values(progress || {}).reduce((n, row) => n + (Array.isArray(row) ? row.filter((x) => Number(x) > 0).length : 0), 0);
  const duelMinutes = Math.ceil((DUEL_ROUND * DUEL_SECONDS_PER_QUESTION) / 60);
  const tiles: RailSpec[] = [
    ...(focal.art === 'key' ? [] : [{ tid: 'comp-room', art: 'arena-room', title: t('Tournoi privé', 'Tounwa prive'), a11y: t('Rejoindre avec un code', 'Antre ak yon kòd'), onPress: () => open('room') }]),
    { tid: 'comp-story', art: 'arena-story', title: t('Mode Histoire', 'Mòd Istwa'), meta: `${stagesDone}/${STAGES_TOTAL}`, progress: STAGES_TOTAL ? stagesDone / STAGES_TOTAL : undefined, a11y: t(`${stagesDone} étapes sur ${STAGES_TOTAL}`, `${stagesDone} etap sou ${STAGES_TOTAL}`), onPress: () => open('story') },
    { tid: 'comp-duel', art: 'arena-duel', title: t('Défier un ami', 'Defye yon zanmi'), meta: `+${DUEL_WIN_XP} XP`, accent: true, a11y: t(`${DUEL_ROUND} questions, ${duelMinutes} min, plus ${DUEL_WIN_XP} XP`, `${DUEL_ROUND} kesyon, ${duelMinutes} min, plis ${DUEL_WIN_XP} XP`), onPress: () => open('duel') },
    { tid: 'comp-activity', art: 'arena-activity', title: t('Mon activité', 'Aktivite mwen'), onPress: () => open('activity') },
  ];

  // ── The live line ────────────────────────────────────────────────────────
  const [records, setRecords] = React.useState<Record<string, { score: number; displayName: string }>>({});
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => getGameRecords()).then((r: any) => { if (alive && r) setRecords(r); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const best = Object.entries(records).filter(([, r]) => r?.displayName).sort((x, y) => (y[1].score || 0) - (x[1].score || 0))[0];
  const bestGame = best ? GAMES.find((g) => g.id === best[0]) : null;
  const activeCount = (entries as unknown[]).length;
  const live = best && bestGame
    ? t(`${best[1].displayName} détient le record de ${bestGame.name} (${best[1].score})`, `${best[1].displayName} gen rekò ${bestGame.nameHt} (${best[1].score})`)
    : activeCount >= 3
      ? t(`${activeCount >= BOARD_PAGE ? `${BOARD_PAGE}+` : activeCount} élèves jouent cette semaine`, `${activeCount} elèv ap jwe semèn sa a`)
      : null;

  const showLeague = !!mySchool || forming.length > 0;

  return (
    <ScrollView testID="arena-competitions" contentContainerStyle={{ paddingBottom }} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
      {/* ═══ The band: navy, full-bleed, continuing the hub's header ═══ */}
      {/* The navy also fills the top overscroll, so a pull never shows a white gap. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: BAND.navy }} />
      <View testID="comp-band" style={{ backgroundColor: BAND.navy, paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: 24, overflow: 'hidden' }}>
        <StadiumArcs />
        <Animated.View entering={reduce ? undefined : FadeInDown.duration(duration.slow).easing(easing.emphasis)}>
          <FocalBlock {...focal} reduce={reduce} t={t} />
        </Animated.View>
      </View>

      <View style={{ paddingHorizontal: SIDE }}>
        {/* ═══ Tes compétitions ═══ */}
        <SectionTitle title={t('Tes compétitions', 'Konpetisyon ou yo')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: SIDE }} testID="comp-rail">
        {tiles.map((x, i) => (
          <Animated.View key={x.tid} entering={reduce ? undefined : FadeInRight.delay(120 + i * 40).duration(duration.base).easing(easing.emphasis)}>
            <RailTile spec={x} />
          </Animated.View>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: SIDE }}>
        {/* ═══ Ton école + Écoles en formation: one league card ═══ */}
        {showLeague ? (
          <>
            <SectionTitle
              title={mySchool ? t('Ton école', 'Lekòl ou') : t('Écoles en formation', 'Lekòl k ap fòme')}
              actionLabel={onOpenBoard ? t('Tout voir', 'Wè tout') : null}
              onAction={onOpenBoard ? () => onOpenBoard('school') : undefined}
              actionAccessibilityLabel={t('Tout le classement des écoles', 'Tout klasman lekòl yo')}
            />
            <View testID="comp-league" style={{ borderRadius: CORNER, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.border, overflow: 'hidden', backgroundColor: colors.bg }}>
              {mySchool ? (
                <PressableScale
                  testID="comp-my-school"
                  onPress={() => { arenaHaptics.choose(); onOpenBoard ? onOpenBoard('school') : navigation.navigate('Leaderboard'); }}
                  accessibilityRole="button"
                  accessibilityLabel={[displaySchoolName(mySchool), status ? schoolStatusText(status, t) : ''].filter(Boolean).join(', ')}
                  pressedScale={0.97}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
                >
                  {/* Yours, marked by an azure rule on the left. */}
                  <View style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2, backgroundColor: colors.azure }} />
                  <SchoolCrest name={mySchool} size={40} shape="heater" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{displaySchoolName(mySchool)}</Text>
                    {status ? (
                      <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                        {status.ranked ? schoolStatusText(status, t) : t(`${Math.min(status.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs pour être classée`, `${Math.min(status.members, TEAM_SIZE)}/${TEAM_SIZE} jwè pou l klase`)}
                      </Text>
                    ) : null}
                    {status && !status.ranked ? (
                      <FillBar value={Math.min(status.members, TEAM_SIZE) / TEAM_SIZE} color={colors.azure} track={colors.surfaceAlt} height={6} delay={200} reduce={reduce} style={{ marginTop: 8 }} />
                    ) : null}
                  </View>
                  {status?.ranked && status.rank ? (
                    <Text style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, color: colors.ink, fontVariant: ['tabular-nums'] }}>{status.rank === 1 ? t('1re', '1ye') : `${status.rank}e`}</Text>
                  ) : null}
                </PressableScale>
              ) : null}

              {forming.length ? (
                <>
                  {mySchool ? (
                    <View style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                      <Text accessibilityRole="header" style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted }}>{t('Écoles en formation', 'Lekòl k ap fòme')}</Text>
                    </View>
                  ) : null}
                  {forming.slice(0, FORMING_MAX).map((s, i, arr) => (
                    <FormingRow key={s.key} s={s} last={i === arr.length - 1} delay={260 + i * 60} reduce={reduce} t={t} />
                  ))}
                </>
              ) : null}
            </View>
          </>
        ) : null}

        {/* ═══ Live: one line after a gently pulsing dot ═══ */}
        {live ? (
          <View testID="comp-live" accessible accessibilityLabel={live} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24 }}>
            <LiveDot color={colors.success} reduce={reduce} />
            <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{live}</Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

/* ── Pieces ─────────────────────────────────────────────────────────────── */

function FocalBlock({ testID, title, meta, action, live, art, stages, onPress, reduce, t }: {
  testID: string; title: string; meta: string; action: string; live: boolean; art: 'trophy' | 'key';
  stages: { labels: string[]; current: number } | null; onPress: () => void; reduce: boolean; t: T;
}) {
  const Art = art === 'trophy' ? ILLUSTRATIONS[artFor('arene.defiDuJour')] : GAME_MOTIFS.key;
  const stageA11y = stages ? t(`Étape : ${stages.labels[stages.current]}`, `Etap : ${stages.labels[stages.current]}`) : '';
  return (
    <PressableScale
      testID={testID}
      onPress={() => { arenaHaptics.choose(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[title, meta, stageA11y, action].filter(Boolean).join(', ')}
      pressedScale={0.97}
      style={{ padding: 16, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: BAND.block, borderWidth: 1, borderColor: BAND.blockLine }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: BAND.text }}>{title}</Text>
          {meta ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              {live ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' }} /> : null}
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: BAND.cream, fontVariant: ['tabular-nums'] }}>{meta}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 10 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: BAND.gold }}>{action}</Text>
            <Icon as={ChevronRight} color={BAND.gold} size="sm" />
          </View>
        </View>
        {/* The gold trophy at 64 on a soft disc of lighter navy. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: BAND.glow, alignItems: 'center', justifyContent: 'center' }}>
          <Art size={64} scheme="dark" bare />
        </View>
      </View>
      {stages ? <SeasonTrack stages={stages} reduce={reduce} /> : null}
    </PressableScale>
  );
}

/** The season track (Stitch v3): thin track, cobalt fill to the current stage, gold milestones with their labels. */
function SeasonTrack({ stages, reduce }: { stages: { labels: string[]; current: number }; reduce: boolean }) {
  const n = stages.labels.length;
  const frac = n > 1 ? stages.current / (n - 1) : 1;
  const fill = useSharedValue(reduce ? frac : 0);
  useEffect(() => {
    fill.value = reduce ? frac : withDelay(240, withTiming(frac, { duration: 700, easing: easing.emphasis }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frac, reduce]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View testID="comp-season-track" style={{ marginTop: 16 }}>
      <View style={{ height: 10, justifyContent: 'center', marginHorizontal: 5 }}>
        <View style={{ height: 3, borderRadius: 2, backgroundColor: BAND.track, overflow: 'hidden' }}>
          <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: BAND.cobalt }, fillStyle]} />
        </View>
        {stages.labels.map((l, i) => {
          const done = i < stages.current;
          const here = i === stages.current;
          const size = 10;
          return (
            <View
              key={l}
              style={{
                position: 'absolute', left: `${(i / (n - 1)) * 100}%`, marginLeft: -size / 2,
                width: size, height: size, borderRadius: size / 2,
                backgroundColor: done || here ? BAND.gold : BAND.navy,
                borderWidth: done ? 0 : 2, borderColor: here ? 'rgba(229,180,80,0.45)' : 'rgba(255,255,255,0.35)',
              }}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        {stages.labels.map((l, i) => (
          <Text key={l} numberOfLines={1} style={{ fontFamily: i === stages.current ? fonts.medium : fonts.regular, fontSize: 13, lineHeight: 18, color: i === stages.current ? BAND.gold : BAND.cream }}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

type RailSpec = { tid: string; art: string; title: string; meta?: string; accent?: boolean; progress?: number; a11y?: string; onPress: () => void };

/** A tall rail tile (120×132): the art on its own tinted ground, the name, one meta; a small ring where there is progress. */
function RailTile({ spec }: { spec: RailSpec }) {
  const { colors } = useTheme();
  const pal = useIllustrationPalette(GAME_ART[spec.art]?.tone ?? 'general');
  return (
    <PressableScale
      testID={spec.tid}
      onPress={spec.onPress}
      accessibilityRole="button"
      accessibilityLabel={[spec.title, spec.a11y ?? spec.meta].filter(Boolean).join('. ')}
      pressedScale={0.97}
      style={{
        width: RAIL_W, height: RAIL_H, padding: 12, justifyContent: 'space-between',
        borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: pal.tile }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <GameArt gameId={spec.art} size={52} radius={10} />
        {spec.progress ? <MiniRing value={spec.progress} color={pal.deep} track={colors.bg} /> : null}
      </View>
      <View>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 19, letterSpacing: -0.15, color: colors.ink }}>{spec.title}</Text>
        {spec.meta ? (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ marginTop: 2, fontFamily: spec.accent ? fonts.medium : fonts.regular, fontSize: 13, lineHeight: 18, color: spec.accent ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>{spec.meta}</Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** A 22pt progress ring (decorative; the meta carries the number). */
function MiniRing({ value, color, track }: { value: number; color: string; track: string }) {
  const size = 22, sw = 3, r = (size - sw) / 2, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={sw} fill="none" />
        {v > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
      </Svg>
    </View>
  );
}

/** The band's quiet pattern: faint stadium arcs on the right (flat strokes, no gradient). */
function StadiumArcs() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: -150, bottom: -150, width: 300, height: 300 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={300} height={300}>
        {[44, 76, 108, 140].map((r, i) => (
          <Circle key={r} cx={150} cy={150} r={r} stroke="#FFFFFF" strokeOpacity={0.055 - i * 0.01} strokeWidth={12} fill="none" />
        ))}
      </Svg>
    </View>
  );
}

function FormingRow({ s, last, delay, reduce, t }: { s: TeamStanding; last: boolean; delay: number; reduce: boolean; t: T }) {
  const { colors } = useTheme();
  const players = Math.min(s.members, TEAM_SIZE);
  const name = displaySchoolName(s.label);
  return (
    <View
      accessible
      accessibilityLabel={t(`${name}, ${players} joueurs sur ${TEAM_SIZE}`, `${name}, ${players} jwè sou ${TEAM_SIZE}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}
    >
      <SchoolCrest name={s.label} size={32} shape="heater" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{name}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{t(`${players}/${TEAM_SIZE} joueurs`, `${players}/${TEAM_SIZE} jwè`)}</Text>
        </View>
        <FillBar value={players / TEAM_SIZE} color={colors.azure} track={colors.surfaceAlt} height={4} delay={delay} reduce={reduce} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

/** A thin progress bar that fills on mount (width only; at rest under Reduce Motion). */
function FillBar({ value, color, track, height, delay, reduce, style }: { value: number; color: string; track: string; height: number; delay: number; reduce: boolean; style?: object }) {
  const v = Math.max(0, Math.min(1, value));
  const w = useSharedValue(reduce ? v : 0);
  useEffect(() => {
    w.value = reduce ? v : withDelay(delay, withTiming(v, { duration: 700, easing: easing.emphasis }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, reduce]);
  const s = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, s]} />
    </View>
  );
}

/** The live dot: a soft halo breathing behind a solid dot (static under Reduce Motion). */
function LiveDot({ color, reduce }: { color: string; reduce: boolean }) {
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduce) { k.value = 0; return undefined; }
    k.value = withRepeat(withSequence(withTiming(1, { duration: 1100 }), withTiming(0, { duration: 1100 })), -1, false);
    return () => cancelAnimation(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.35 * (1 - k.value), transform: [{ scale: 1 + k.value * 0.9 }] }));
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: color }, halo]} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}
