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
import { CHALLENGE_ROUND } from '../../utils/triviaIntent';
import React, { useEffect, useMemo } from 'react';
import { ScrollView, Text, View, StyleSheet, useWindowDimensions } from 'react-native';
import PressableScale from '../ui/PressableScale';
import { useNavigation } from '@react-navigation/native';
import Animated, { FadeInDown, FadeInRight, useSharedValue, useAnimatedStyle, withDelay, withTiming, withRepeat, withSequence, cancelAnimation } from 'react-native-reanimated';
import { ChevronRight } from 'lucide-react-native';
import { listMine, listPublic, formatLabel, type MyTournament, type Tournament as UserTournament } from '../../services/tournoisService';
import { useMyChallenges } from '../../hooks/useMyChallenges';
import { duelOutcome } from '../../utils/duels';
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
import { untilMidnight, dailyLeftLabel } from './dailyTime';
/** Défi du jour facts (same values as ArenaPlaySections' DAILY_XP / DAILY_ROUND; not imported: that module pulls the services in). */
const DAILY_XP = 50;
const DAILY_ROUND = 10;

type T = (fr: string, ht: string) => string;

/** The Arène mood (handoff): navy band, cobalt track, gold accents, lavender soft text. */
export const BAND = {
  navy: '#142440',
  /** A FILLED tile on the band (item 3: never a translucent fill under a hairline). */
  block: '#1E3358',
  /** The segment track on the band: a filled well, no outline. */
  track2: '#0F1D36',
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
/** A duel is the app's fixed challenge round (utils/triviaIntent CHALLENGE_ROUND, 5). */
const DUEL_ROUND = CHALLENGE_ROUND;
const STAGES_TOTAL = STORY_CHAPTERS.length * STAGES_PER_CHAPTER;
const FORMING_MAX = 3;
const GRID_GAP = 12;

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
  /** The hub's title band: first in the scroll, so it scrolls away. */
  header?: React.ReactNode;
  /** Start today's Défi du jour (listed under "À venir"). */
  onDaily?: () => void;
}

export default function ArenaCompetitions({ onPractice, onDuel, onMiniGames, onOpenBoard, onScroll, paddingBottom = 120, onDaily, header }: ArenaCompetitionsProps) {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const signedIn = !!user?.uid;

  const hub = useArenaHub();
  const now = useNow(30000);
  const { profile, daily } = useTrivia();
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
        meta: '',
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
  // Three tiles in one row, four as 2 × 2: whole names, nothing cut at the edge.
  const { width: screenW } = useWindowDimensions();
  const cols = tiles.length === 3 ? 3 : 2;
  const tileW = Math.floor(((screenW || 390) - SIDE * 2 - GRID_GAP * (cols - 1)) / cols);

  return (
    <ScrollView testID="arena-competitions" style={{ flex: 1 }} contentContainerStyle={{ paddingBottom }} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
      {header}
      {/* ═══ The focal, on the band's navy (R7): only the hub's title + segments
          are pinned (≤ 150pt); this block continues the navy and SCROLLS. A navy
          filler above it keeps an overscroll from ever showing white over navy. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: BAND.navy }} />
      <View testID="comp-band" style={{ backgroundColor: BAND.navy, paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: 20, overflow: 'hidden' }}>
        <StadiumArcs />
        <Animated.View entering={reduce ? undefined : FadeInDown.duration(duration.slow).easing(easing.emphasis)}>
          <FocalBlock {...focal} reduce={reduce} t={t} />
        </Animated.View>
      </View>

      <View style={{ paddingHorizontal: SIDE }}>
        {/* ═══ Tes compétitions: a grid, never a rail that cuts a word (item 14) ═══ */}
        <SectionTitle title={t('Tes compétitions', 'Konpetisyon ou yo')} />
        <View testID="comp-rail" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
          {tiles.map((x, i) => (
            <Animated.View key={x.tid} style={{ width: tileW }} entering={reduce ? undefined : FadeInRight.delay(120 + i * 40).duration(duration.base).easing(easing.emphasis)}>
              <RailTile spec={x} compact={tiles.length === 3} />
            </Animated.View>
          ))}
        </View>

        {/* ═══ Ton école + Écoles en formation: one league card ═══ */}
        {showLeague ? (
          <>
            <SectionTitle
              title={mySchool ? t('Ton école', 'Lekòl ou') : t('Écoles en formation', 'Lekòl k ap fòme')}
              actionLabel={onOpenBoard ? t('Tout voir', 'Wè tout') : null}
              onAction={onOpenBoard ? () => onOpenBoard('school') : undefined}
              actionAccessibilityLabel={t('Tout le classement des écoles', 'Tout klasman lekòl yo')}
            />
            <View testID="comp-league" style={{ borderRadius: CORNER, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface }}>
              {mySchool ? (
                <PressableScale
                  testID="comp-my-school"
                  onPress={() => { arenaHaptics.choose(); onOpenBoard ? onOpenBoard('school') : navigation.navigate('Leaderboard'); }}
                  accessibilityRole="button"
                  accessibilityLabel={[displaySchoolName(mySchool), status ? schoolStatusText(status, t) : ''].filter(Boolean).join(', ')}
                  pressedScale={0.97}
                  // Yours: a FILLED tint row (R7), the same selection language as the rest of the app.
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: colors.azureSoft }}
                >
                  <SchoolCrest name={mySchool} size={40} shape="heater" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{displaySchoolName(mySchool)}</Text>
                    {status ? (
                      <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                        {status.ranked ? schoolStatusText(status, t) : t(`${Math.min(status.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs pour être classée`, `${Math.min(status.members, TEAM_SIZE)}/${TEAM_SIZE} jwè pou l klase`)}
                      </Text>
                    ) : null}
                    {status && !status.ranked ? (
                      <FillBar value={Math.min(status.members, TEAM_SIZE) / TEAM_SIZE} color={colors.azure} track={colors.bg} height={6} delay={200} reduce={reduce} style={{ marginTop: 8 }} />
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
                    <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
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

        {/* ═══ Ton bilan / À venir / Tes tournois / Derniers résultats (item 4) ═══ */}
        <CompetitionRecord t={t} signedIn={signedIn} stagesDone={stagesDone} onOpenTournois={() => run({ kind: 'navigate', screen: 'Tournois' })} onDuel={() => open('duel')} onStory={() => open('story')} />
        <CompetitionLists
          t={t}
          isCreole={isCreole}
          uid={user?.uid ?? null}
          now={now}
          daily={onDaily ? { done: !!daily?.completedToday, onPress: () => { arenaHaptics.choose(); onDaily(); } } : null}
          championship={tour && p.kind !== 'none' ? { title: tour.title || t('Championnat inter-écoles', 'Chanpyona ant lekòl'), at: tour.startsAt, schools, onPress: () => open('champ') } : null}
          lastChampionship={!tour && hub.lastFinished && focal.testID !== 'comp-focal-results' ? hub.lastFinished : null}
          onOpenTournament={(tid) => run({ kind: 'navigate', screen: 'Tournois', params: tid ? { tournamentId: tid } : undefined })}
          onOpenChampResult={(id) => run({ kind: 'navigate', screen: 'ArenaResult', params: { tournamentId: id } })}
        />
      </View>
    </ScrollView>
  );
}

/* ── Item 4: the student's record and the competition calendar ─────────── */

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan', 'fev', 'mas', 'avr', 'me', 'jen', 'jiy', 'out', 'sep', 'okt', 'nov', 'des'];

/** Day and short month of `ms` in Haïti time, for the calendar chip. Null when unknown. */
export function calendarParts(ms: number, isCreole: boolean): { day: string; month: string } | null {
  if (!ms || !Number.isFinite(ms)) return null;
  const d = new Date(ms - 5 * 3600000); // Port-au-Prince (UTC-5; close enough for a date chip)
  return { day: String(d.getUTCDate()), month: (isCreole ? MONTHS_HT : MONTHS_FR)[d.getUTCMonth()] };
}

/** Wins / played from the duels you sent and that came back. */
export function duelRecord(played: { challengerScore: number; opponent: { score: number } | null }[]): { won: number; played: number } {
  let won = 0;
  for (const c of played) if (duelOutcome(c as any) === 'won') won += 1;
  return { won, played: played.length };
}

function CompetitionRecord({ t, signedIn, stagesDone, onOpenTournois, onDuel, onStory }: { t: T; signedIn: boolean; stagesDone: number; onOpenTournois: () => void; onDuel: () => void; onStory?: () => void }) {
  const { colors } = useTheme();
  const { played } = useMyChallenges();
  const uid = useStore((s) => s.user?.uid ?? null);
  const [mineCount, setMineCount] = React.useState(0);
  useEffect(() => {
    let alive = true;
    if (!uid) { setMineCount(0); return undefined; }
    Promise.resolve().then(() => listMine(uid)).then((rows) => { if (alive) setMineCount((rows || []).length); }).catch(() => {});
    return () => { alive = false; };
  }, [uid]);
  if (!signedIn) return null;
  const rec = duelRecord(played as any);
  // R7: the structure stays when empty (zeros + one action). Duels: the ones you
  // SENT that came back (received duels are not listable under the rules).
  const stats = [
    { key: 'duels', value: `${rec.won}/${rec.played}`, label: t('défis gagnés', 'defi genyen'), a11y: t(`${rec.won} défis gagnés sur ${rec.played} envoyés`, `${rec.won} defi genyen sou ${rec.played} voye`), onPress: onDuel },
    { key: 'tournois', value: String(mineCount), label: mineCount > 1 ? t('tournois', 'tounwa') : t('tournoi', 'tounwa'), a11y: undefined, onPress: onOpenTournois },
    { key: 'story', value: `${stagesDone}/${STAGES_TOTAL}`, label: t('étapes Histoire', 'etap Istwa'), a11y: undefined, onPress: onStory },
  ] as { key: string; value: string; label: string; a11y?: string; onPress?: () => void }[];
  const empty = rec.played === 0 && mineCount === 0 && stagesDone === 0;
  return (
    <>
      <SectionTitle title={t('Ton bilan', 'Bilan ou')} />
      <View testID="comp-record" style={{ flexDirection: 'row', gap: 12 }}>
        {stats.map((x) => (
          <PressableScale
            key={x.key}
            testID={`comp-record-${x.key}`}
            onPress={x.onPress}
            disabled={!x.onPress}
            pressedScale={0.97}
            accessibilityRole={x.onPress ? 'button' : undefined}
            accessibilityLabel={x.a11y ?? `${x.value} ${x.label}`}
            style={{ flex: 1, paddingVertical: 14, paddingHorizontal: 12, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: colors.surface }}
          >
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: empty ? colors.muted : colors.ink, fontVariant: ['tabular-nums'] }}>{x.value}</Text>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted }}>{x.label}</Text>
          </PressableScale>
        ))}
      </View>
      {empty ? (
        <PressableScale testID="comp-record-cta" onPress={() => { arenaHaptics.choose(); onDuel(); }} pressedScale={0.97} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, minHeight: 44, marginTop: 4 }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.azure }}>{t('Lance ton premier défi', 'Lanse premye defi ou')}</Text>
          <Icon as={ChevronRight} color={colors.azure} size="sm" />
        </PressableScale>
      ) : null}
    </>
  );
}

type ListRow = { key: string; at: number; title: string; meta: string; live?: boolean; onPress: () => void };

function CompetitionLists({ t, isCreole, uid, now, daily, championship, lastChampionship, onOpenTournament, onOpenChampResult }: {
  t: T; isCreole: boolean; uid: string | null; now: number;
  /** Today's Défi du jour: always real, so "À venir" is never empty (R7). */
  daily: { done: boolean; onPress: () => void } | null;
  championship: { title: string; at: number; schools: number; onPress: () => void } | null;
  lastChampionship: any | null;
  onOpenTournament: (tid?: string) => void;
  onOpenChampResult: (id: string) => void;
}) {
  const [open, setOpen] = React.useState<UserTournament[]>([]);
  const [finished, setFinished] = React.useState<UserTournament[]>([]);
  const [mine, setMine] = React.useState<MyTournament[]>([]);
  useEffect(() => {
    let alive = true;
    const safe = <X,>(p: () => Promise<X[]>, set: (x: X[]) => void) =>
      Promise.resolve().then(p).then((rows) => { if (alive) set(Array.isArray(rows) ? rows : []); }).catch(() => {});
    safe(() => listPublic('open'), setOpen);
    safe(() => listPublic('finished'), setFinished);
    if (uid) safe(() => listMine(uid), setMine); else setMine([]);
    return () => { alive = false; };
  }, [uid]);

  const players = (n: number) => (n > 0 ? t(`${n} joueur${n > 1 ? 's' : ''}`, `${n} jwè`) : '');
  const today = new Date(now);
  const left = untilMidnight(today);
  const dailyRow: ListRow[] = daily ? [{
    key: 'daily',
    at: daily.done ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12).getTime() : now,
    title: t('Défi du jour', 'Defi jodi a'),
    meta: [`+${DAILY_XP} XP`, t(`${DAILY_ROUND} questions`, `${DAILY_ROUND} kesyon`), dailyLeftLabel(daily.done, left, t)].join(' / '),
    onPress: daily.onPress,
  }] : [];
  const upcoming: ListRow[] = [
    ...dailyRow,
    ...(championship ? [{ key: 'champ', at: championship.at, title: championship.title, meta: [championship.schools > 0 ? t(`${championship.schools} écoles`, `${championship.schools} lekòl`) : '', t('Inter-écoles', 'Ant lekòl')].filter(Boolean).join(' / '), onPress: championship.onPress }] : []),
    ...open.slice(0, 3).map((x) => ({
      key: x.id, at: x.startsAt, title: x.title, live: x.state === 'running',
      meta: [x.state === 'running' ? t('En cours', 'An kou') : formatLabel(x.format, isCreole), players(x.playerCount)].filter(Boolean).join(' / '),
      onPress: () => onOpenTournament(x.id),
    })),
  ];
  const yours: ListRow[] = mine.slice(0, 3).map((x) => ({
    key: x.tid, at: x.startsAt, title: x.title,
    meta: [x.role === 'creator' ? t('Créé par toi', 'Ou kreye l') : t('Joueur', 'Jwè'), formatLabel(x.format, isCreole), x.startsAt > now ? t('à venir', 'pou vini') : ''].filter(Boolean).join(' / '),
    onPress: () => onOpenTournament(x.tid),
  }));
  const results: ListRow[] = [
    ...(lastChampionship ? [{ key: `champ-${lastChampionship.id}`, at: lastChampionship.startsAt, title: lastChampionship.title || t('Championnat', 'Chanpyona'), meta: t('Championnat / résultats', 'Chanpyona / rezilta'), onPress: () => onOpenChampResult(lastChampionship.id) }] : []),
    ...finished.filter((x) => x.winner).slice(0, 3).map((x) => ({
      key: `f-${x.id}`, at: x.startsAt, title: x.title,
      meta: [t(`Gagnant : ${x.winner!.displayName}`, `Ganyan : ${x.winner!.displayName}`), players(x.playerCount)].filter(Boolean).join(' / '),
      onPress: () => onOpenTournament(x.id),
    })),
  ];
  const seeAll = { actionLabel: t('Tout voir', 'Wè tout'), onAction: () => onOpenTournament() };
  return (
    <>
      {upcoming.length ? (<><SectionTitle title={t('À venir', 'K ap vini')} {...seeAll} /><CalendarList testID="comp-upcoming" rows={upcoming} isCreole={isCreole} /></>) : null}
      {yours.length ? (<><SectionTitle title={t('Tes tournois', 'Tounwa ou yo')} {...seeAll} /><CalendarList testID="comp-mine" rows={yours} isCreole={isCreole} /></>) : null}
      {results.length ? (<><SectionTitle title={t('Derniers résultats', 'Dènye rezilta')} /><CalendarList testID="comp-results" rows={results} isCreole={isCreole} /></>) : null}
    </>
  );
}

/** One filled card of rows, each led by a calendar chip (day / month). */
function CalendarList({ rows, isCreole, testID }: { rows: ListRow[]; isCreole: boolean; testID: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ borderRadius: CORNER, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface }}>
      {rows.map((r, i) => {
        const cal = calendarParts(r.at, isCreole);
        return (
          <PressableScale
            key={r.key}
            onPress={() => { arenaHaptics.choose(); r.onPress(); }}
            pressedScale={0.98}
            accessibilityRole="button"
            accessibilityLabel={[r.title, r.meta, cal ? `${cal.day} ${cal.month}` : ''].filter(Boolean).join(', ')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.border }}
          >
            <View style={{ width: 44, height: 48, borderRadius: CORNER, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
              {cal ? (
                <>
                  <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>{cal.day}</Text>
                  <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, color: colors.muted }}>{cal.month}</Text>
                </>
              ) : <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.muted }}>/</Text>}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{r.title}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {r.live ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} /> : null}
                <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{r.meta}</Text>
              </View>
            </View>
            <Icon as={ChevronRight} color={colors.muted} size="sm" />
          </PressableScale>
        );
      })}
    </View>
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
      style={{ padding: 16, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: BAND.block }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: BAND.text }}>{title}</Text>
          {meta ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              {live ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' }} /> : null}
              <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: BAND.cream, fontVariant: ['tabular-nums'] }}>{meta}</Text>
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

/** A grid tile (R7): one surface colour for every tile (the art carries the colour), the art, the name, one meta; a small ring where there is progress. */
function RailTile({ spec, compact = false }: { spec: RailSpec; compact?: boolean }) {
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
        minHeight: compact ? 136 : 120, padding: 12, justifyContent: 'space-between',
        borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: colors.surface }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <GameArt gameId={spec.art} size={compact ? 44 : 48} radius={10} />
        {spec.progress ? <MiniRing value={spec.progress} color={pal.deep} track={colors.bg} /> : null}
      </View>
      <View style={{ marginTop: 10 }}>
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
        {/* TF Dec 30: every school name on one line; long ones shrink to fit. */}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{name}</Text>
        <Text style={{ marginTop: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{t(`${players}/${TEAM_SIZE} joueurs`, `${players}/${TEAM_SIZE} jwè`)}</Text>
        <FillBar value={players / TEAM_SIZE} color={colors.azure} track={colors.bg} height={4} delay={delay} reduce={reduce} style={{ marginTop: 6 }} />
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
