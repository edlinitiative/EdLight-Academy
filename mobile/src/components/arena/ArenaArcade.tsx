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
import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Activity, ChevronRight, Crown, Flag, KeyRound, Map as MapIcon, School as SchoolIcon, Swords, Users, Zap } from 'lucide-react-native';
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
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { groupDigits } from '../games/night';
import PressableScale from '../ui/PressableScale';
import ArenaHubPanel from './ArenaHubPanel';
import arenaHaptics from './arenaHaptics';
import { cabinetAction, cabinetCopy, type CabinetAction, type CabinetKey } from './arcadeCabinets';
import Avatar from './art/avatars/Avatar';
import SchoolCrest from './art/crest/SchoolCrest';
import { displaySchoolName } from './schoolName';
import { SECTION_GAP, BottomAction, BOTTOM_ACTION_HEIGHT, BOTTOM_ACTION_HEIGHT_WITH_LINK } from '../bd';
import Button from '../ui/Button';
import { tabBarSpace } from '../../navigation/tabBarSpace';

type T = (fr: string, ht: string) => string;

/** Weekly entries the lobby reads (the rival rule needs to know the page size). */
const BOARD_PAGE = 50;
const SIDE = 16;
/** A duel is a 10-question round (web utils/duels DUEL_ROUND). */
const DUEL_ROUND = 10;
/** A quick game is a 10-question round (screens/arena/ArenaQuickScreen QUICK_ROUND_SIZE). */
const QUICK_ROUND = 10;
/** Every stage of the Mode Histoire campaign. */
const STAGES_TOTAL = STORY_CHAPTERS.length * STAGES_PER_CHAPTER;

export interface ArenaArcadeProps {
  onPractice: () => void;
  onDuel: () => void;
  /** Open the mini-games (the Jeux tab's Jouer segment). */
  onMiniGames: () => void;
  /**
   * Round 6 (Ted: primary actions live at the bottom, in thumb reach): the
   * arcade owns its scroll view and pins its primary in bd BottomAction.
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

export default function ArenaArcade({ onPractice, onDuel, onMiniGames, tabBar = true, header, paddingTop = 0, onScroll }: ArenaArcadeProps) {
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
  const myTeamAll = useMemo(() => (mySchool ? teamStandingFor(standings, mySchool) : null), [standings, mySchool]);
  const board = useMemo(() => splitPodium(standings), [standings]);
  const qualifiedAll = useMemo(() => standings.filter((s) => s.qualified).length, [standings]);

  const weekStandings = useMemo(() => rankTeams(weekGroups ?? []), [weekGroups]);
  const myWeek = useMemo(() => (mySchool ? teamStandingFor(weekStandings, mySchool) : null), [weekStandings, mySchool]);
  const qualifiedWeek = useMemo(() => weekStandings.filter((s) => s.qualified).length, [weekStandings]);
  const rival = useMemo(() => pickRival({
    entries: entries as WeeklyEntry[], uid: user?.uid || null, myXp: Number((myEntry as any)?.xp) || 0,
    myRank: myRank ?? null, school: mySchool, pageSize: BOARD_PAGE,
  }), [entries, user?.uid, myEntry, myRank, mySchool]);
  const pseudo = (((profile?.leaderboard as any)?.displayName || (myEntry as any)?.displayName || '') as string).trim() || null;

  // "Dans mon école": this week's board, restricted to the student's school.
  const ladder = useMemo(() => {
    if (!myKey) return [] as WeeklyEntry[];
    return (entries as WeeklyEntry[]).filter((e: any) => e?.school && normalizeName(String(e.school)) === myKey);
  }, [entries, myKey]);
  const ladderShown = useMemo(() => {
    const top = ladder.slice(0, 3);
    const meIdx = user?.uid ? ladder.findIndex((e) => e.id === user.uid) : -1;
    return meIdx >= 3 ? [...top, ladder[meIdx]] : top;
  }, [ladder, user?.uid]);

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
  const rankedTop = topSchools(board);
  const showPodium = rankedTop.length >= 2;
  const soleLeader = rankedTop.length === 1 ? displaySchoolName(rankedTop[0].label) : null;
  const modesFirst = !showPodium && !signedIn && !eventOpen;
  // r11: guests get the standard bar ("Se connecter" | "Créer un compte"); the
  // quick game moves into the list as its own row. Signed in, the primary is
  // "Partie rapide" and the one text action picks a school when none is set.
  const signIn = () => { setActiveTab?.('signin'); toggleAuthModal(); };
  const signUp = () => { setActiveTab?.('signup'); toggleAuthModal(); };
  const barLink: { label: string; onPress: () => void; hint?: string } | null = !signedIn
    ? { label: t('Se connecter', 'Konekte'), onPress: signIn }
    : !mySchool
      ? { label: t('Choisir mon école', 'Chwazi lekòl mwen'), onPress: () => run({ kind: 'navigate', screen: 'Leaderboard' }), hint: t('Ton école entre dans la course', 'Lekòl ou antre nan kous la') }
      : null;
  const barHeight = barLink ? BOTTOM_ACTION_HEIGHT_WITH_LINK : BOTTOM_ACTION_HEIGHT;
  const scrollBottom = (tabBar ? tabBarSpace(insets.bottom) : Math.max(insets.bottom, 12)) + barHeight + 16;
  const duelMinutes = Math.ceil((DUEL_ROUND * DUEL_SECONDS_PER_QUESTION) / 60);
  const story = cabinetCopy('story', t, {
    storyNextDept: storyNext ? STORY_CHAPTERS[storyNext.chapter].dept : null,
    storyStarted: stars > 0,
  });

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingTop, paddingBottom: scrollBottom }} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
    {header}
    <View testID="arena-arcade">
      {/* ═══ The schools in front: a light ranking strip (≥ 2 ranked), full names ═══ */}
      {showPodium ? (
        <View style={{ paddingHorizontal: SIDE }}>
          <Podium board={board} myKey={myKey} mine={myTeamAll} t={t} />
        </View>
      ) : null}

      {/* ═══ The lobby (signed in): you, your school's place, your rival. The
          primary lives in the BottomAction below. ═══ */}
      {signedIn ? (
      <View style={{ paddingHorizontal: SIDE, gap: 12, marginTop: showPodium ? SECTION_GAP : 8 }}>
        {signedIn ? (
          <View
            accessible
            accessibilityLabel={[
              pseudo || t('Toi', 'Ou'),
              t(`niveau ${level?.level || 1}`, `nivo ${level?.level || 1}`),
              mySchool ? t(`tu joues pour ${mySchool}`, `w ap jwe pou ${mySchool}`) : null,
              myRank ? t(`${myRank}e cette semaine`, `${myRank}yèm semèn sa a`) : null,
            ].filter(Boolean).join(', ')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Avatar seed={user?.uid || 'toi'} config={myAvatar} size={40} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: C.ink }}>
                {pseudo || t('Toi', 'Ou')}
              </Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.muted }}>
                {[
                  t(`Niveau ${level?.level || 1}`, `Nivo ${level?.level || 1}`),
                  myRank ? t(`${myRank}ᵉ cette semaine`, `${myRank}yèm semèn sa a`) : null,
                ].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        ) : null}

        {signedIn && mySchool && myWeek ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {schoolPlaceLine(myWeek, qualifiedWeek, t)}
          </Text>
        ) : null}

        {signedIn && rival.status === 'rival' ? (
          <Text accessible style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {t(`Rival : ${rival.entry.displayName || 'un joueur'}, ${groupDigits(rival.gap)} XP devant`, `Rival : ${rival.entry.displayName || 'yon jwè'}, ${groupDigits(rival.gap)} XP devan`)}
          </Text>
        ) : signedIn && rival.status === 'leader' ? (
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Crown color={C.gold} size={16} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.ink }}>{t('En tête cette semaine', 'An tèt semèn sa a')}</Text>
          </View>
        ) : null}

      </View>
      ) : null}

      <View style={{ paddingHorizontal: SIDE }}>
        {/* ═══ The championship, when an event is open: its one action ═══ */}
        {eventOpen ? (
          <View>
            <SectionHead title={t('Championnat', 'Chanpyona')} live t={t} />
            <ArenaHubPanel variant="arcade" onPractice={onPractice} onDuel={onDuel} />
          </View>
        ) : null}

        {/* ═══ Modes — no header (round 7: the tab is the context). The list hangs
            under the sticky tabs; it gets its own top rule only when something sits
            above it (never two rules within 24pt). ═══ */}
        <View style={modesFirst ? null : { marginTop: SECTION_GAP, borderTopWidth: 1, borderTopColor: C.hairline }}>
          {/* r11: the quick game leads the list (guests and signed-in alike). */}
          <Lane
            tid="cabinet-quick"
            icon={Zap}
            title={t('Partie rapide', 'Pati rapid')}
            meta={t(`${QUICK_ROUND} questions`, `${QUICK_ROUND} kesyon`)}
            action={t('Jouer', 'Jwe')}
            onPress={() => open('quick')}
          />
          <Lane
            tid="cabinet-duel"
            icon={Swords}
            title={t('Défier un ami', 'Defye yon zanmi')}
            sub={t(`${DUEL_ROUND} questions · ${duelMinutes} min · +${DUEL_WIN_XP} XP`, `${DUEL_ROUND} kesyon · ${duelMinutes} min · +${DUEL_WIN_XP} XP`)}
            action={t('Lancer un défi', 'Lanse yon defi')}
            a11y={t('Défi d’un ami. Un lien, un gagnant.', 'Defi yon zanmi. Yon lyen, yon gayan.')}
            onPress={() => open('duel')}
          />
          {/* r10: the private tournament sits with the other people-modes. */}
          <Lane
            tid="cabinet-room"
            icon={KeyRound}
            title={t('Tournoi privé', 'Tounwa prive')}
            // r11: no value until a code is set (none is stored yet) — the row just opens.
            a11y={t('Rejoindre avec un code', 'Antre ak yon kòd')}
            action={t('Ouvrir', 'Louvri')}
            onPress={() => open('room')}
          />
          {/* Signed out: ONE row for the school (round 7) — it opens sign-in, where
              the school is chosen. Signed in: the school board + the championship. */}
          {!signedIn ? (
            <Lane
              tid="cabinet-school"
              icon={SchoolIcon}
              title={t('Choisir mon école', 'Chwazi lekòl mwen')}
              meta={t('Aucune', 'Okenn')}
              metaA11y={t('Aucune école', 'Okenn lekòl')}
              action={t('Se connecter', 'Konekte')}
              a11y={t('Ton école entre dans la course', 'Lekòl ou antre nan kous la')}
              onPress={signIn}
            />
          ) : null}
          {signedIn ? (
          <>
          <Lane
            tid="cabinet-board"
            icon={Users}
            title={t('Dans mon école', 'Nan lekòl mwen')}
            // No school: the row title alone (sign-in / school choice is offered once, under the button).
            sub={mySchool
              ? [displaySchoolName(mySchool), myWeek ? shortPlace(myWeek, t) : null].filter(Boolean).join(' · ')
              : null}
            action={t('Le classement', 'Klasman an')}
            a11y={t('Classement. Écoles et joueurs.', 'Klasman. Lekòl ak jwè.')}
            onPress={() => open('board')}
          >
            {mySchool && ladderShown.length > 0 ? (
              <View style={{ gap: 6, marginTop: 8 }} accessibilityLabel={t(`Cette semaine à ${mySchool}`, `Semèn sa a nan ${mySchool}`)}>
                {ladderShown.map((e) => {
                  const me = e.id === user?.uid;
                  return (
                    <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={[arenaType.num, { width: 16, fontSize: 13, color: C.faint }]}>{ladder.indexOf(e) + 1}</Text>
                      <Avatar seed={e.id} config={(e as any).avatar} size={22} still />
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: me ? fonts.bold : fonts.regular, fontSize: 15, color: C.ink }}>{me ? t('Toi', 'Ou') : e.displayName}</Text>
                      <Text style={[arenaType.num, { fontSize: 13, color: C.ink }]}>{groupDigits(Number(e.xp) || 0)} <Text style={{ fontSize: 13, color: C.muted }}>XP</Text></Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Lane>
          <Lane
            tid="cabinet-champ"
            icon={Flag}
            title={t('Représenter mon école', 'Reprezante lekòl mwen')}
            sub={eventOpen
              ? t('Championnat ouvert', 'Chanpyona ouvè')
              : soleLeader
                ? t(`${soleLeader} en tête`, `${soleLeader} an tèt`)
                : t(`Équipes de ${TEAM_SIZE} · ${rankedSchools(qualifiedAll)}`, `Ekip ${TEAM_SIZE} · ${qualifiedAll} lekòl klase`)}
            live={eventOpen}
            meta={mySchool && myTeamAll?.qualified && myTeamAll.rank > 0 ? `${myTeamAll.rank}/${qualifiedAll}` : undefined}
            metaA11y={mySchool && myTeamAll?.qualified && myTeamAll.rank > 0
              ? t(`${mySchool}, ${myTeamAll.rank}e sur ${qualifiedAll}`, `${mySchool}, ${myTeamAll.rank}yèm sou ${qualifiedAll}`)
              : undefined}
            action={eventOpen ? t('Voir', 'Gade') : t('Le championnat', 'Chanpyona a')}
            a11y={t('Championnat. Toutes les écoles, en direct.', 'Chanpyona. Tout lekòl yo, an dirèk.')}
            onPress={() => open('champ')}
          />
          </>
          ) : null}
          {/* r11: "Mon activité" joins the top group (after "Choisir mon école"). */}
          <Lane
            tid="cabinet-activity"
            icon={Activity}
            title={t('Mon activité', 'Aktivite mwen')}
            action={t('Ouvrir', 'Louvri')}
            onPress={() => open('activity')}
          />
        </View>

        {/* ═══ En solo (r8: was "Pour t’entraîner"; r10: Mode Histoire only) ═══ */}
        <SectionHead title={t('En solo', 'An solo')} t={t} />
        <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
          <Lane
            tid="cabinet-story"
            icon={MapIcon}
            title={story.title}
            sub={storyNext
              ? t(`Région ${STORY_CHAPTERS[storyNext.chapter].dept}`, `Rejyon ${STORY_CHAPTERS[storyNext.chapter].dept}`)
              : story.sub}
            meta={t(`${stagesDone}/${STAGES_TOTAL} étapes`, `${stagesDone}/${STAGES_TOTAL} etap`)}
            metaA11y={t(`${stagesDone} étapes sur ${STAGES_TOTAL}`, `${stagesDone} etap sou ${STAGES_TOTAL}`)}
            action={story.cta}
            onPress={() => open('story')}
          />
        </View>

        {/* ═══ Schools still forming their five ═══ */}
        {formingRest.length ? <Forming schools={formingRest} myKey={myKey} t={t} /> : null}
      </View>
    </View>
    </ScrollView>

    {/* ═══ The one primary, in thumb reach above the tab bar (guests: the standard account ask) ═══ */}
    <BottomAction tabBar={tabBar}>
      {signedIn ? (
        <Button
          label={t('Partie rapide', 'Pati rapid')}
          onPress={() => open('quick')}
          fullWidth
          accessibilityLabel={t('Partie rapide', 'Pati rapid')}
        />
      ) : (
        <Button label={t('Créer un compte', 'Kreye yon kont')} onPress={signUp} fullWidth accessibilityLabel={t('Créer un compte', 'Kreye yon kont')} />
      )}
      {barLink ? (
        <Button variant="text" size="sm" label={barLink.label} onPress={barLink.onPress} fullWidth accessibilityLabel={barLink.label} />
      ) : null}
    </BottomAction>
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
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs · il en manque ${s.needed}`,
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} jwè · manke ${s.needed}`,
  );
}

/** "3ᵉ cette semaine" or "4/5 joueurs" — the value half of a school line. */
function shortPlace(s: TeamStanding, t: T): string {
  if (s.qualified && s.rank > 0) return t(`${s.rank}ᵉ cette semaine`, `${s.rank}yèm semèn sa a`);
  return t(`${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs`, `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} jwè`);
}

/** The strip's schools: the top three RANKED schools only (forming ones live under "En formation"). */
function topSchools(board: ReturnType<typeof splitPodium>): TeamStanding[] {
  return [...board.podium, ...board.rest].filter((s) => s.qualified && s.rank > 0).slice(0, 3);
}

/** Every school list: one crest silhouette and size, so the column reads as one. */
export const CREST_SIZE = 28;
/** Rank column (ranked lists only), shared with the full Classement school board. */
export const RANK_COL = 28;

/** "4/5 élèves" — a forming school's value (r10: the unit is back, as "élèves"). */
function unrankedValue(s: TeamStanding, t: T): string {
  const n = `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE}`;
  return t(`${n} élèves`, `${n} elèv`);
}

/* ── Pieces ─────────────────────────────────────────────────────────────── */

function TextLink({ label, onPress, accessibilityHint }: { label: string; onPress: () => void; accessibilityHint?: string }) {
  return (
    <PressableScale onPress={onPress} pressedScale={1} hitSlop={10} accessibilityRole="link" accessibilityLabel={label} accessibilityHint={accessibilityHint} style={{ minHeight: 32, justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.signal }}>{label}</Text>
    </PressableScale>
  );
}

function SectionHead({ title, action, onAction, live = false, first = false, t }: { title: string; action?: string; onAction?: () => void; live?: boolean; first?: boolean; t: T }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: first ? 8 : SECTION_GAP, marginBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.live }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: C.ink, flexShrink: 1 }}>{title}</Text>
        {live ? <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.live }}>{t('Ouvert', 'Louvri')}</Text> : null}
      </View>
      {action && onAction ? <TextLink label={action} onPress={onAction} /> : null}
    </View>
  );
}

/** A small line icon (lucide-react-native) — round 12: every game/mode row leads with one. */
type RowIcon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
/** Game/mode row icons: 22pt, the action ink blue, stroke 2. */
const LANE_ICON = 22;

/**
 * One hairline row in the app's standard row style: a leading 22pt line icon,
 * a Source Sans bold title,
 * an optional value line, an optional value on the right and a chevron. The
 * whole row presses; the action's name is the accessibility hint.
 */
function Lane({
  tid, icon: Icon, title, sub, action, onPress, children, meta, metaA11y, live = false, a11y,
}: {
  /** testID of the pressable (the tests press each destination). */
  tid: string;
  /** Leading line icon (round 12), 22pt in the action ink blue. */
  icon?: RowIcon;
  title: string;
  sub?: string | null;
  action: string;
  onPress: () => void;
  children?: React.ReactNode;
  meta?: string;
  metaA11y?: string;
  live?: boolean;
  a11y?: string;
}) {
  const twoLine = !!sub || !!children;
  return (
    <PressableScale
      testID={tid}
      onPress={onPress}
      pressedScale={1}
      accessibilityRole="button"
      accessibilityLabel={[title, sub, metaA11y, a11y].filter(Boolean).join('. ')}
      accessibilityHint={action}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: twoLine ? 64 : 52, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.hairline }}
    >
      {Icon ? (
        // Centred on the row; a row with an inline list (Dans mon école) keeps it on the title line.
        <View style={children ? { alignSelf: 'flex-start', height: 22, justifyContent: 'center' } : null} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon color={C.signal} size={LANE_ICON} strokeWidth={2} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: C.ink }}>{title}</Text>
        {sub ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            {live ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.live }} /> : null}
            <Text style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.faint, fontVariant: ['tabular-nums'] }}>{sub}</Text>
          </View>
        ) : null}
        {children}
      </View>
      {meta ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: C.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text> : null}
      <ChevronRight color={C.faint} size={20} />
    </PressableScale>
  );
}

/** One ranked school row: rank, crest, the full name (never truncated), team XP (unit 2pt smaller). */
function SchoolRow({ rank, label, xp, mine, a11y }: { rank: string; label: string; xp: number; mine: boolean; a11y: string }) {
  return (
    <View
      accessible
      accessibilityLabel={a11y}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }}
    >
      <Text style={[arenaType.num, { width: RANK_COL, fontSize: 15, color: mine ? C.signal : C.muted }]}>{rank}</Text>
      <SchoolCrest name={label} size={CREST_SIZE} shape="heater" />
      <Text style={{ flex: 1, marginRight: 4, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: mine ? C.signal : C.ink }}>{displaySchoolName(label)}</Text>
      <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: C.ink, fontVariant: ['tabular-nums'] }}>{groupDigits(xp)} <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: C.muted }}>XP</Text></Text>
    </View>
  );
}

/**
 * The top three schools as plain rows (topSchools: ranked first, then the
 * nearest to qualifying), then the student's own school when it is not among
 * them. Ranked rows show the number and team XP; forming rows no number and
 * "n/5 joueurs".
 */
function Podium({ board, myKey, mine, t }: {
  board: ReturnType<typeof splitPodium>; myKey: string | null; mine: TeamStanding | null; t: T;
}) {
  const top = topSchools(board);
  // Your school joins the strip only when it is ranked (unranked → "En formation").
  const showMine = !!mine && !!myKey && mine.qualified && mine.rank > 0 && !top.some((s) => s.key === myKey);
  const row = (s: TeamStanding, own: boolean) => {
    const name = displaySchoolName(s.label);
    return (
      <SchoolRow
        key={s.key}
        rank={String(s.rank)}
        label={s.label}
        xp={s.teamXp}
        mine={own}
        a11y={t(`${own ? 'Ton école, ' : ''}${s.rank}e : ${name}, ${groupDigits(s.teamXp)} XP`, `${own ? 'Lekòl ou, ' : ''}${s.rank}yèm : ${name}, ${groupDigits(s.teamXp)} XP`)}
      />
    );
  };
  if (!top.length && !showMine) return null;
  const count = top.length + (showMine ? 1 : 0);
  const title = count === 1 ? t('École en tête', 'Lekòl ki an tèt') : t('Les écoles en tête', 'Lekòl ki an tèt yo');
  return (
    <View>
      <SectionHead title={title} first t={t} />
      <View accessibilityRole="list" accessibilityLabel={title} style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
        {top.map((s) => row(s, myKey === s.key))}
        {showMine && mine ? row(mine, true) : null}
      </View>
    </View>
  );
}

/** Schools still forming their five: unnumbered (no rank column), "n/5 élèves" on the right, names up to two lines (r8). */
function Forming({ schools, myKey, t }: { schools: TeamStanding[]; myKey: string | null; t: T }) {
  return (
    <View>
      <SectionHead title={t('Écoles en formation', 'Lekòl k ap fòme')} t={t} />
      <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
        {schools.map((s) => {
          const players = Math.min(s.members, TEAM_SIZE);
          const name = displaySchoolName(s.label);
          return (
            <View
              key={s.key}
              accessible
              accessibilityLabel={t(`${myKey === s.key ? 'Ton école : ' : ''}${name}, non classée, ${players} joueurs sur ${TEAM_SIZE}, il en manque ${s.needed}`, `${myKey === s.key ? 'Lekòl ou : ' : ''}${name}, pa klase, ${players} jwè sou ${TEAM_SIZE}, manke ${s.needed}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }}
            >
              <SchoolCrest name={s.label} size={CREST_SIZE} shape="heater" />
              <Text numberOfLines={2} ellipsizeMode="tail" style={{ flex: 1, marginRight: 4, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: myKey === s.key ? C.signal : C.ink }}>{name}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: C.muted, fontVariant: ['tabular-nums'] }}>{unrankedValue(s, t)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
