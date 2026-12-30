/**
 * The Arène as an arcade, on the phone — the native port of the web /arena
 * (src/pages/arena/ArenaArcade.tsx; Ted, Oct 2026: "it should almost feel
 * like an arcade game", then "on the mobile phone - i don't get the arena
 * experience?").
 *
 * Premium pass (2026-12-27): a white page that opens on a light ranking strip
 * (the top three schools, full names, one rank format; the night city band
 * and its ticker are gone; ranked schools only), the lobby with the screen's one
 * primary (r11: "Partie rapide" signed in, the account ask for guests, pinned at the bottom), then the modes (no header) and "En solo" as
 * standard hairline rows with chevrons, no helper captions. Rendered in both Arène hosts (the
 * ArenaHub root route and the Jeux tab's Arène segment).
 *
 * Before Boards the pieces were:
 *
 *   city      the night city: real schools as pixel buildings, tallest in the
 *             middle, yours lit; the real standings on a ticker (ArenaCity)
 *   lobby     you, your school's real place this week, your rival (the shared
 *             rule — never invented), or the one step that is missing
 *   champ     the championship cabinet: the one event action that applies
 *             now (ArenaHubPanel variant="arcade" — rejoin, results, register,
 *             watch, alerts), or the honest "nothing scheduled"
 *   cabinets  Mode Histoire · Défi d'un ami · Partie rapide · Tournoi privé ·
 *             Mini-jeux · Classement (arcadeCabinets.ts pins each destination)
 *   podium    the top qualified schools on podium steps, the rest listed,
 *             schools still forming their five apart and unnumbered
 *
 * Every number comes from the board or the student's own progress.
 */
import { CHALLENGE_ROUND } from '../../utils/triviaIntent';
import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, Play, School as SchoolIcon, Swords } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useArenaHub } from '../../hooks/useArena';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { useStoryProgress } from '../../hooks/useStoryProgress';
import { normalizeName, rankTeams, teamStandingFor, TEAM_SIZE, type TeamStanding } from '../../../../shared/leaderboardAgg';
import { splitPodium } from '../../../../shared/arena/podium';
import { DUEL_SECONDS_PER_QUESTION, DUEL_WIN_XP, pickRival, type WeeklyEntry } from '../../../../shared/arena/rival';
import { STAGES_PER_CHAPTER, STORY_CHAPTERS, nextStage, totalStars } from '../../../../shared/arenaStory';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { groupDigits } from '../games/night';
import PressableScale from '../ui/PressableScale';
import ArenaHubPanel from './ArenaHubPanel';
import arenaHaptics from './arenaHaptics';
import { cabinetAction, cabinetCopy, type CabinetAction, type CabinetKey } from './arcadeCabinets';
import Avatar from './art/avatars/Avatar';
import SchoolCrest from './art/crest/SchoolCrest';
import { displaySchoolName } from './schoolName';
import { ActionBar, actionBarSpace } from '../bd';
import { getGameRecords } from '../../services/leaderboardService';
import { weekEndCountdown } from '../leaderboardCountdown';
import { GAMES } from '../../data/games';
import { GameArt } from '../games/gameArt';
import { CORNER } from '../../theme/theme';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

/** Weekly entries the lobby reads (the rival rule needs to know the page size). */
const BOARD_PAGE = 50;
const SIDE = 16;
/** A duel is the app's fixed challenge round (utils/triviaIntent CHALLENGE_ROUND, 5). */
const DUEL_ROUND = CHALLENGE_ROUND;
/** A quick game is a 10-question round (screens/arena/ArenaQuickScreen QUICK_ROUND_SIZE). */
const QUICK_ROUND = 10;
/** Every stage of the Mode Histoire campaign. */
const STAGES_TOTAL = STORY_CHAPTERS.length * STAGES_PER_CHAPTER;

export interface ArenaArcadeProps {
  onPractice: () => void;
  onDuel: () => void;
  /** Open the mini-games (the Jeux tab's Jouer segment). */
  onMiniGames: () => void;
  /** Open the full Classement on a scope (the weekly podium's tap). Falls back to the Leaderboard route. */
  onOpenBoard?: (scope: 'school') => void;
  /**
   * Round 6 (Ted: primary actions live at the bottom, in thumb reach): the
   * arcade owns its scroll view and pins its primary in the bd ActionBar.
   * `tabBar` = the host shows the floating tab bar (Jeux tab) — false on the
   * pushed ArenaHub route.
   */
  tabBar?: boolean;
  /** Content above the arcade inside the scroll view (ArenaHub's demo/championnat note). */
  header?: React.ReactNode;
  /** Top padding of the scroll content (the host's sticky tabs carry their own 12pt inset). */
  paddingTop?: number;
  /** Scroll events, so the host's sticky tabs can show their hairline only while content is under them (r11). */
  onScroll?: (e: { nativeEvent: { contentOffset: { y: number } } }) => void;
}

export default function ArenaArcade({ onPractice, onDuel, onMiniGames, onOpenBoard, tabBar = true, header, paddingTop = 0, onScroll }: ArenaArcadeProps) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  useColorScheme(); // re-render on a theme switch (arenaBoard reads it live)
  const isCreole = useStore((s) => s.language) === 'ht';
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const signedIn = !!user?.uid;

  const hub = useArenaHub();
  const { profile, level } = useTrivia();
  const { avatar: myAvatar } = useMyAvatar();
  const { progress } = useStoryProgress();

  // The ranking strip stands on the all-time board (as on the web);
  // the lobby's "this week" lines on the weekly one.
  const { groups: allGroups } = useCollectives('school', 'all');
  const { groups: weekGroups } = useCollectives('school', 'week');
  const { entries, myEntry, myRank } = useLeaderboard(BOARD_PAGE, 'week');

  const mySchool: string | null = signedIn
    ? (((profile?.leaderboard as any)?.school || (myEntry as any)?.school || null) as string | null)
    : null;
  const myKey = mySchool ? normalizeName(mySchool) : null;

  const standings = useMemo(() => rankTeams(allGroups ?? []), [allGroups]);
  const board = useMemo(() => splitPodium(standings), [standings]);

  const weekStandings = useMemo(() => rankTeams(weekGroups ?? []), [weekGroups]);
  const myWeek = useMemo(() => (mySchool ? teamStandingFor(weekStandings, mySchool) : null), [weekStandings, mySchool]);
  const qualifiedWeek = useMemo(() => weekStandings.filter((s) => s.qualified).length, [weekStandings]);
  const rival = useMemo(() => pickRival({
    entries: entries as WeeklyEntry[], uid: user?.uid || null, myXp: Number((myEntry as any)?.xp) || 0,
    myRank: myRank ?? null, school: mySchool, pageSize: BOARD_PAGE,
  }), [entries, user?.uid, myEntry, myRank, mySchool]);
  const pseudo = (((profile?.leaderboard as any)?.displayName || (myEntry as any)?.displayName || '') as string).trim() || null;

  // Schools still forming their five: listed only under "En formation" (the
  // top list is ranked schools only, so nothing appears twice).
  const formingRest = board.forming;

  const storyNext = nextStage(progress);
  const stars = totalStars(progress);
  // Stages cleared (any star), counted from the same progress the map uses.
  const stagesDone = Object.values(progress || {}).reduce((n, row) => n + (Array.isArray(row) ? row.filter((x) => Number(x) > 0).length : 0), 0);

  const run = (action: CabinetAction) => {
    arenaHaptics.choose();
    if (action.kind === 'practice') onPractice();
    else if (action.kind === 'duel') onDuel();
    else if (action.kind === 'mini') onMiniGames();
    else navigation.navigate(action.screen, action.params);
  };
  const open = (key: CabinetKey) => run(cabinetAction(key, hub.primary));

  const eventOpen = hub.primary.kind !== 'none';
  // Round 6: the ranking strip shows only when two or more schools are ranked;
  // a single leader folds into the "Représenter mon école" subline instead.
  // Live context (Ted: "I feel it is missing something"): this week's top
  // schools, a pulse line, the scheduled event — real data only.
  const weekTop = weekStandings.filter((x) => x.qualified && x.rank > 0).slice(0, 3);
  const [records, setRecords] = React.useState<Record<string, { score: number; displayName: string }>>({});
  React.useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => getGameRecords()).then((r: any) => { if (alive && r) setRecords(r); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const activeCount = (entries as unknown[]).length;
  const recordLine = (() => {
    const best = Object.entries(records).filter(([, r]) => r?.displayName).sort((x, y) => (y[1].score || 0) - (x[1].score || 0))[0];
    const game = best ? GAMES.find((g) => g.id === best[0]) : null;
    return best && game ? t(`${best[1].displayName} détient le record de ${game.name} (${best[1].score})`, `${best[1].displayName} gen rekò ${game.nameHt} (${best[1].score})`) : null;
  })();
  const countLabel = activeCount >= BOARD_PAGE ? `${BOARD_PAGE}+` : String(activeCount);
  const countLine = activeCount > 0
    ? activeCount === 1
      ? t('1 élève joue cette semaine', '1 elèv ap jwe semèn sa a')
      : t(`${countLabel} élèves jouent cette semaine`, `${countLabel} elèv ap jwe semèn sa a`)
    : null;
  // A crowd reads as life; a lone player does not — then the record holder says more.
  const pulse: string | null = activeCount >= 3 ? countLine : (recordLine ?? countLine);
  const openBoard = () => { arenaHaptics.choose(); if (onOpenBoard) onOpenBoard('school'); else navigation.navigate('Leaderboard'); };
  // r11: guests get the standard bar ("Se connecter" | "Créer un compte"); the
  // quick game moves into the list as its own row. Signed in, the primary is
  // "Partie rapide" and the one text action picks a school when none is set.
  const signIn = () => { setActiveTab?.('signin'); toggleAuthModal(); };
  // Direction A bottom bar: "Partie rapide" is the primary for everyone (guests
  // play too; the account ask lives on Home and Profil only, Ted 2026-12-28).
  // The text action: "Mon école" while a signed-in student has none, else "Défier".
  const needsSchool = signedIn && !mySchool;
  const scrollBottom = actionBarSpace(insets.bottom, tabBar);
  const duelMinutes = Math.ceil((DUEL_ROUND * DUEL_SECONDS_PER_QUESTION) / 60);
  const story = cabinetCopy('story', t, {
    storyNextDept: storyNext ? STORY_CHAPTERS[storyNext.chapter].dept : null,
    storyStarted: stars > 0,
  });

  // Direction A, Arène (Ted 2026-12-28: "too much text … more cute cards, more
  // artsy"): one illustrated banner for the most important thing, then the modes
  // as crafted 64pt icon tiles (one short meta each), the leading schools as a
  // small podium, the forming schools as a crest rail.
  const champBanner = eventOpen || (signedIn && !!mySchool);
  const storyMeta = `${stagesDone}/${STAGES_TOTAL}`;
  const tiles: TileSpec[] = [
    { tid: 'cabinet-quick', art: 'arena-quick', title: t('Partie rapide', 'Pati rapid'), meta: t(`${QUICK_ROUND} questions`, `${QUICK_ROUND} kesyon`), action: t('Jouer', 'Jwe'), onPress: () => open('quick') },
    { tid: 'cabinet-duel', art: 'arena-duel', title: t('Défier un ami', 'Defye yon zanmi'), meta: `+${DUEL_WIN_XP} XP`, a11y: t(`Défi d’un ami. ${DUEL_ROUND} questions, ${duelMinutes} min, plus ${DUEL_WIN_XP} XP.`, `Defi yon zanmi. ${DUEL_ROUND} kesyon, ${duelMinutes} min, plis ${DUEL_WIN_XP} XP.`), action: t('Lancer un défi', 'Lanse yon defi'), onPress: () => open('duel') },
    { tid: 'cabinet-room', art: 'arena-room', title: t('Tournoi privé', 'Tounwa prive'), a11y: t('Rejoindre avec un code', 'Antre ak yon kòd'), action: t('Ouvrir', 'Louvri'), onPress: () => open('room') },
    ...(!signedIn
      ? [{ tid: 'cabinet-school', art: 'arena-school', title: t('Mon école', 'Lekòl mwen'), meta: t('Aucune', 'Okenn'), a11y: t('Choisir mon école. Aucune école. Ton école entre dans la course', 'Okenn lekòl. Lekòl ou antre nan kous la'), action: t('Se connecter', 'Konekte'), onPress: signIn }]
      : [{ tid: 'cabinet-board', art: 'arena-school', title: t('Dans mon école', 'Nan lekòl mwen'), meta: mySchool && myWeek ? shortPlace(myWeek, t) : undefined, a11y: t('Classement. Écoles et joueurs.', 'Klasman. Lekòl ak jwè.'), action: t('Le classement', 'Klasman an'), onPress: () => open('board') }]),
    { tid: 'cabinet-story', art: 'arena-story', title: story.title, meta: storyMeta, a11y: t(`${stagesDone} étapes sur ${STAGES_TOTAL}`, `${stagesDone} etap sou ${STAGES_TOTAL}`), action: story.cta, onPress: () => open('story') },
    { tid: 'cabinet-activity', art: 'arena-activity', title: t('Mon activité', 'Aktivite mwen'), action: t('Ouvrir', 'Louvri'), onPress: () => open('activity') },
  ];
  const bannerTitle = eventOpen
    ? ((hub.primary.kind !== 'none' && hub.primary.tournament.title) || t('Championnat', 'Chanpyona'))
    : mySchool ? displaySchoolName(mySchool) : '';
  const tour = hub.primary.kind !== 'none' ? hub.primary.tournament : null;
  const bannerMeta = tour
    ? hub.primary.kind === 'watch' || hub.primary.kind === 'rejoin'
      ? t('En direct', 'An dirèk')
      : hub.primary.kind === 'results'
        ? t('Résultats', 'Rezilta')
        : eventDate(tour.startsAt, isCreole)
    : schoolPlaceLine(myWeek, qualifiedWeek, t);

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingTop, paddingBottom: scrollBottom }} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
    {header}
    <View testID="arena-arcade" style={{ paddingHorizontal: SIDE }}>
      {/* ═══ The championship (or your school's race): one compact row, only when
          it applies (Ted 2026-12-28: no big cards; Partie rapide is a tile). ═══ */}
      {champBanner ? (
        <ChampRow
          title={bannerTitle}
          meta={bannerMeta}
          live={hub.primary.kind === 'watch' || hub.primary.kind === 'rejoin'}
          a11y={[t('Représenter mon école', 'Reprezante lekòl mwen'), bannerTitle, bannerMeta].join('. ')}
          onPress={() => open('champ')}
        />
      ) : null}

      {/* ═══ You (signed in): face, level, rank, rival — one compact block ═══ */}
      {signedIn ? (
        <View
          accessible
          accessibilityLabel={[
            pseudo || t('Toi', 'Ou'),
            t(`niveau ${level?.level || 1}`, `nivo ${level?.level || 1}`),
            myRank ? t(`${myRank}e cette semaine`, `${myRank}yèm semèn sa a`) : null,
            rival.status === 'rival' ? t(`rival ${rival.entry.displayName || 'un joueur'}, ${rival.gap} XP devant`, `rival ${rival.entry.displayName || 'yon jwè'}, ${rival.gap} XP devan`) : null,
          ].filter(Boolean).join(', ')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: champBanner ? 16 : 4 }}
        >
          <Avatar seed={user?.uid || 'toi'} config={myAvatar} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink }}>{pseudo || t('Toi', 'Ou')}</Text>
            <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: C.muted, fontVariant: ['tabular-nums'] }}>
              {rival.status === 'rival'
                ? t(`Rival : ${rival.entry.displayName || 'un joueur'}, ${groupDigits(rival.gap)} XP devant`, `Rival : ${rival.entry.displayName || 'yon jwè'}, ${groupDigits(rival.gap)} XP devan`)
                : rival.status === 'leader'
                  ? t('En tête cette semaine', 'An tèt semèn sa a')
                  : t(`Niveau ${level?.level || 1}`, `Nivo ${level?.level || 1}`)}
            </Text>
          </View>
          {myRank ? (
            <Text style={{ fontFamily: fonts.numeral, fontSize: 22, color: C.ink, fontVariant: ['tabular-nums'] }}>
              {myRank}<Text style={{ fontFamily: fonts.heading, fontSize: 13, color: C.muted }}>{t('e', 'yèm')}</Text>
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* ═══ The modes: crafted icon tiles, three per row ═══ */}
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 24, marginTop: champBanner || signedIn ? 24 : 8 }}
      >
        {tiles.map((x) => <ModeTile key={x.tid} spec={x} />)}
      </View>

      {/* ═══ The championship, when an event is open: its one action ═══ */}
      {eventOpen ? (
        <View>
          <SectionHead title={t('Championnat', 'Chanpyona')} live t={t} />
          <ArenaHubPanel variant="arcade" onPractice={onPractice} onDuel={onDuel} />
        </View>
      ) : null}

      {/* ═══ The leading schools: a small podium ═══ */}
      {weekTop.length ? <WeekPodium schools={weekTop} myKey={myKey} countdown={weekEndCountdown(t)} onPress={openBoard} t={t} /> : null}

      {/* ═══ The pulse: one live line, no box ═══ */}
      {pulse ? (
        <View accessible accessibilityLabel={pulse} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: weekTop.length ? 16 : 28 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.success }} />
          <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: C.ink }}>{pulse}</Text>
        </View>
      ) : null}

      {/* ═══ Schools still forming their five: a crest rail ═══ */}
      {formingRest.length ? <Forming schools={formingRest} myKey={myKey} t={t} /> : null}
    </View>
    </ScrollView>

    {/* ═══ The one primary, in thumb reach above the tab bar ═══ */}
    <ActionBar
      tabBar={tabBar}
      secondary={needsSchool
        ? { label: t('Mon école', 'Lekòl mwen'), icon: SchoolIcon, onPress: () => run({ kind: 'navigate', screen: 'Leaderboard' }), accessibilityLabel: t('Choisir mon école', 'Chwazi lekòl mwen') }
        : { label: t('Défier', 'Defye'), icon: Swords, onPress: () => open('duel'), accessibilityLabel: t('Défier un ami', 'Defye yon zanmi') }}
      primary={{ label: t('Partie rapide', 'Pati rapid'), icon: Play, onPress: () => open('quick') }}
    />
    </View>
  );
}

/** "1 école classée" / "3 écoles classées" (French plural from 2). */
export function rankedSchools(n: number): string {
  return n === 1 ? '1 école classée' : `${n} écoles classées`;
}

function schoolPlaceLine(s: TeamStanding | null, qualified: number, t: T): string {
  if (!s) return t('Pas encore classée cette semaine', 'Poko klase semèn sa a');
  if (s.qualified && s.rank > 0) return t(`${s.rank}e sur ${qualified} écoles cette semaine`, `${s.rank}yèm sou ${qualified} lekòl semèn sa a`);
  return t(
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs / il en manque ${s.needed}`,
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} jwè / manke ${s.needed}`,
  );
}

/** "3ᵉ cette semaine" or "4/5 joueurs" — the value half of a school line. */
function shortPlace(s: TeamStanding, t: T): string {
  if (s.qualified && s.rank > 0) return t(`${s.rank}ᵉ cette semaine`, `${s.rank}yèm semèn sa a`);
  return t(`${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs`, `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} jwè`);
}


/** Every school list: one crest silhouette and size, so the column reads as one. */
export const CREST_SIZE = 28;
/** Rank column (ranked lists only), shared with the full Classement school board. */
export const RANK_COL = 28;

/* ── Pieces ─────────────────────────────────────────────────────────────── */

function SectionHead({ title, live = false, t }: { title: string; live?: boolean; t: T }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 32, marginBottom: 12 }}>
      {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.live }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: C.ink, flexShrink: 1 }}>{title}</Text>
      {live ? <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.live }}>{t('Ouvert', 'Louvri')}</Text> : null}
    </View>
  );
}

/** The championship / your school's race: one compact tonal row (≤ 64pt). */
function ChampRow({ title, meta, live, a11y, onPress }: { title: string; meta: string; live?: boolean; a11y: string; onPress: () => void }) {
  return (
    <PressableScale
      testID="cabinet-champ"
      onPress={onPress}
      pressedScale={0.98}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: C.surface, marginTop: 4 }}
    >
      <GameArt gameId={live ? 'arena-live' : 'arena-champ'} size={40} radius={10} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink }}>{title}</Text>
        <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: live ? C.live : C.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text>
      </View>
      <Icon as={ChevronRight} color={C.faint} size="md" />
    </PressableScale>
  );
}

type TileSpec = { tid: string; art: string; title: string; meta?: string; a11y?: string; action: string; onPress: () => void };

/** One mode: a 64pt crafted icon, the name, at most one short meta. */
function ModeTile({ spec }: { spec: TileSpec }) {
  return (
    <PressableScale
      testID={spec.tid}
      onPress={spec.onPress}
      pressedScale={0.94}
      accessibilityRole="button"
      accessibilityLabel={[spec.title, spec.a11y ?? spec.meta].filter(Boolean).join('. ')}
      accessibilityHint={spec.action}
      style={{ width: '33.333%', alignItems: 'center' }}
    >
      <GameArt gameId={spec.art} size={64} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ marginTop: 8, paddingHorizontal: 4, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.2, color: C.ink, textAlign: 'center' }}>{spec.title}</Text>
      {spec.meta ? (
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.muted, fontVariant: ['tabular-nums'], textAlign: 'center' }}>{spec.meta}</Text>
      ) : null}
    </PressableScale>
  );
}

/**
 * "Cette semaine": the top three schools of the week as a small stepped podium
 * (2nd, 1st, 3rd), crest, rank, short name, weekly XP in bold, with the
 * week's countdown as one grey line. Visible to everyone; taps to Classement.
 */
function WeekPodium({ schools, myKey, countdown, onPress, t }: {
  schools: TeamStanding[]; myKey: string | null; countdown: string; onPress: () => void; t: T;
}) {
  const order = schools.length === 3 ? [schools[1], schools[0], schools[2]] : schools;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 32, marginBottom: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: C.ink }}>{t('Cette semaine', 'Semèn sa a')}</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: C.muted, fontVariant: ['tabular-nums'] }}>{countdown}</Text>
      </View>
      <PressableScale
        testID="week-podium"
        onPress={onPress}
        pressedScale={0.98}
        accessibilityRole="button"
        accessibilityLabel={[t('Les écoles en tête cette semaine', 'Lekòl ki an tèt semèn sa a'), ...schools.map((s) => `${s.rank}. ${displaySchoolName(s.label)}, ${groupDigits(s.teamXp)} XP`)].join('. ')}
        accessibilityHint={t('Ouvre le classement des écoles', 'Louvri klasman lekòl yo')}
        style={{ flexDirection: 'row', alignItems: 'flex-end' }}
      >
        {order.map((s) => {
          const first = s.rank === 1;
          const own = myKey === s.key;
          return (
            <View key={s.key} style={{ flex: 1, alignItems: 'center', paddingBottom: first ? 12 : 0 }}>
              <SchoolCrest name={s.label} size={first ? 44 : 36} shape="heater" />
              <Text style={{ marginTop: 6, fontFamily: fonts.numeral, fontSize: 17, lineHeight: 22, color: own ? C.signal : C.ink, fontVariant: ['tabular-nums'] }}>{s.rank}</Text>
              <Text numberOfLines={1} style={{ maxWidth: 112, fontFamily: fonts.heading, fontSize: 13, lineHeight: 18, color: own ? C.signal : C.ink }}>{shortSchool(s.label)}</Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: C.ink, fontVariant: ['tabular-nums'] }}>
                {groupDigits(s.teamXp)}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: C.muted }}> XP</Text>
              </Text>
            </View>
          );
        })}
      </PressableScale>
    </View>
  );
}

/** "Institution Saint-Louis de Gonzague" → "Saint-Louis de Gonzague": drop the generic type word for the podium. */
function shortSchool(label: string): string {
  const name = displaySchoolName(label);
  const short = name.replace(/^(Institution|Institut|Collège|Lycée|École|Ecole|Centre|Complexe Éducatif|Complexe)\s+(de\s+|du\s+|des\s+)?/i, '');
  return short.length >= 3 ? short : name;
}

/** "Sam. 3 janv., 15 h" — the event's start, in the student's language. */
function eventDate(ms: number, ht: boolean): string {
  if (!ms) return '';
  const d = new Date(ms);
  const day = d.toLocaleDateString(ht ? 'fr-HT' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const m = d.getMinutes();
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${d.getHours()} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
}

/** Schools still forming their five: a horizontal rail of crests, "n/5 élèves" under each. */
function Forming({ schools, myKey, t }: { schools: TeamStanding[]; myKey: string | null; t: T }) {
  return (
    <View>
      <SectionHead title={t('Écoles en formation', 'Lekòl k ap fòme')} t={t} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 16 }} style={{ marginHorizontal: -SIDE }}>
        <View style={{ width: SIDE - 16 }} />
        {schools.map((s) => {
          const players = Math.min(s.members, TEAM_SIZE);
          const name = displaySchoolName(s.label);
          const own = myKey === s.key;
          return (
            <View
              key={s.key}
              accessible
              accessibilityLabel={t(`${own ? 'Ton école : ' : ''}${name}, non classée, ${players} joueurs sur ${TEAM_SIZE}, il en manque ${s.needed}`, `${own ? 'Lekòl ou : ' : ''}${name}, pa klase, ${players} jwè sou ${TEAM_SIZE}, manke ${s.needed}`)}
              style={{ width: 112, alignItems: 'center' }}
            >
              <SchoolCrest name={s.label} size={40} shape="heater" />
              <Text style={{ marginTop: 6, fontFamily: fonts.heading, fontSize: 13, lineHeight: 17, color: own ? C.signal : C.ink, textAlign: 'center' }}>{name}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.muted, fontVariant: ['tabular-nums'] }}>{t(`${players}/${TEAM_SIZE} élèves`, `${players}/${TEAM_SIZE} elèv`)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
