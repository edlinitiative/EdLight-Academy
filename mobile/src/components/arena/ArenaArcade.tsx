/**
 * The Arène as an arcade, on the phone — the native port of the web /arena
 * (src/pages/arena/ArenaArcade.tsx; Ted, Oct 2026: "it should almost feel
 * like an arcade game", then "on the mobile phone - i don't get the arena
 * experience?").
 *
 * Boards (2026-12-27), matching the website's redesigned /arena: a white page,
 * the night city as ONE contained band, the lobby in the one fill with the
 * screen's one primary ("Jouer une partie"), "Trois façons de gagner" and
 * "Pour t'entraîner" as hairline rows with text-link actions, and the schools
 * as ranked rows with tabular numbers. Rendered in both Arène hosts (the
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
import { Text, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Crown } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useArenaHub } from '../../hooks/useArena';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { useStoryProgress } from '../../hooks/useStoryProgress';
import { normalizeName, rankTeams, teamStandingFor, TEAM_SIZE, type TeamStanding } from '../../../../shared/leaderboardAgg';
import { cityLineup } from '../../../../shared/arena/arcadeCity';
import { splitPodium } from '../../../../shared/arena/podium';
import { DUEL_SECONDS_PER_QUESTION, DUEL_WIN_XP, pickRival, type WeeklyEntry } from '../../../../shared/arena/rival';
import { MAX_STARS, STORY_CHAPTERS, nextStage, totalStars } from '../../../../shared/arenaStory';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { groupDigits } from '../games/night';
import PressableScale from '../ui/PressableScale';
import { ArenaButton } from './ArenaKit';
import ArenaHubPanel from './ArenaHubPanel';
import arenaHaptics from './arenaHaptics';
import { cabinetAction, cabinetCopy, type CabinetAction, type CabinetKey } from './arcadeCabinets';
import Avatar from './art/avatars/Avatar';
import SchoolCrest from './art/crest/SchoolCrest';
import ArenaCity from './city/ArenaCity';

type T = (fr: string, ht: string) => string;

/** Weekly entries the lobby reads (the rival rule needs to know the page size). */
const BOARD_PAGE = 50;
const SIDE = 16;
/** A duel is a 10-question round (web utils/duels DUEL_ROUND). */
const DUEL_ROUND = 10;

export interface ArenaArcadeProps {
  onPractice: () => void;
  onDuel: () => void;
  /** Open the mini-games (the Jeux tab's Jouer segment). */
  onMiniGames: () => void;
}

export default function ArenaArcade({ onPractice, onDuel, onMiniGames }: ArenaArcadeProps) {
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  useColorScheme(); // re-render on a theme switch (arenaBoard reads it live)
  const isCreole = useStore((s) => s.language) === 'ht';
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const signedIn = !!user?.uid;

  const hub = useArenaHub();
  const { profile, level } = useTrivia();
  const { avatar: myAvatar } = useMyAvatar();
  const { progress } = useStoryProgress();

  // The city and the board stand on the all-time board (as on the web);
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
  const towers = useMemo(() => cityLineup(standings, myTeamAll), [standings, myTeamAll]);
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

  // The race leader: the first qualified school, else the biggest one forming.
  const leader = board.ranked[0] ?? null;

  const storyNext = nextStage(progress);
  const stars = totalStars(progress);

  const run = (action: CabinetAction) => {
    arenaHaptics.choose();
    if (action.kind === 'practice') onPractice();
    else if (action.kind === 'duel') onDuel();
    else if (action.kind === 'mini') onMiniGames();
    else navigation.navigate(action.screen, action.params);
  };
  const open = (key: CabinetKey) => run(cabinetAction(key, hub.primary));

  const eventOpen = hub.primary.kind !== 'none';
  const duelMinutes = Math.ceil((DUEL_ROUND * DUEL_SECONDS_PER_QUESTION) / 60);
  const story = cabinetCopy('story', t, {
    storyNextDept: storyNext ? STORY_CHAPTERS[storyNext.chapter].dept : null,
    storyStarted: stars > 0,
  });

  return (
    <View testID="arena-arcade">
      {/* ═══ The night: one contained band, edge to edge ═══ */}
      <ArenaCity towers={towers} myKey={myKey} standings={standings} animate={focused} t={t} />

      {/* ═══ The lobby: the one fill, the one primary ═══ */}
      <View style={{ backgroundColor: C.surface, paddingHorizontal: SIDE, paddingVertical: 20, gap: 12 }}>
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
              <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, color: C.ink }}>
                {pseudo || t('Toi', 'Ou')}
              </Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: C.muted }}>
                {[
                  t(`Niveau ${level?.level || 1}`, `Nivo ${level?.level || 1}`),
                  myRank ? t(`${myRank}ᵉ cette semaine`, `${myRank}yèm semèn sa a`) : null,
                  mySchool,
                ].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {mySchool ? <SchoolCrest name={mySchool} size={28} /> : null}
          </View>
        ) : (
          <Text style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: C.ink }}>
            {t('Ton école. Ton rival. Ta prochaine victoire.', 'Lekòl ou. Rival ou. Pwochen viktwa ou.')}
          </Text>
        )}

        {signedIn && mySchool && myWeek ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: C.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {schoolPlaceLine(myWeek, qualifiedWeek, t)}
          </Text>
        ) : null}

        {signedIn && rival.status === 'rival' ? (
          <Text accessible style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: C.muted, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {t(`Rival : ${rival.entry.displayName || 'un joueur'}, ${groupDigits(rival.gap)} XP devant`, `Rival : ${rival.entry.displayName || 'yon jwè'}, ${groupDigits(rival.gap)} XP devan`)}
          </Text>
        ) : signedIn && rival.status === 'leader' ? (
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Crown color={C.gold} size={16} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: C.ink }}>{t('En tête cette semaine', 'An tèt semèn sa a')}</Text>
          </View>
        ) : null}

        <View style={{ gap: 6, marginTop: 4 }}>
          <ArenaButton
            label={t('Jouer une partie', 'Jwe yon pati')}
            variant={eventOpen ? 'secondary' : 'primary'}
            onPress={() => open('quick')}
            accessibilityHint={t('10 questions de tous les thèmes', '10 kesyon tout tèm')}
            style={eventOpen ? { backgroundColor: C.bg } : undefined}
          />
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: C.faint, fontVariant: ['tabular-nums'] }}>
            {signedIn
              ? t('10 questions de tous les thèmes', '10 kesyon tout tèm')
              : t('10 questions de tous les thèmes · sans compte', '10 kesyon tout tèm · san kont')}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 }}>
          <TextLink label={t('Défier un ami', 'Defye yon zanmi')} onPress={() => open('duel')} />
          {!signedIn ? (
            <TextLink label={t('Se connecter', 'Konekte')} onPress={toggleAuthModal} />
          ) : !mySchool ? (
            <TextLink
              label={t('Choisir mon école', 'Chwazi lekòl mwen')}
              onPress={() => run({ kind: 'navigate', screen: 'Leaderboard' })}
              accessibilityHint={t('Son bâtiment apparaîtra dans la ville', 'Batiman l ap parèt nan vil la')}
            />
          ) : null}
        </View>

        {leader ? (
          <View
            accessible
            accessibilityLabel={t(`En tête de la course : ${leader.label}, ${groupDigits(leader.teamXp)} XP d’équipe`, `An tèt kous la : ${leader.label}, ${groupDigits(leader.teamXp)} XP ekip`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.hairline }}
          >
            <SchoolCrest name={leader.label} size={22} />
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: C.muted }}>
              {t('En tête : ', 'An tèt : ')}<Text style={{ fontFamily: fonts.bold, color: C.ink }}>{leader.label}</Text>
            </Text>
            <Text style={[arenaType.num, { fontSize: 14, color: C.ink }]}>{groupDigits(leader.teamXp)} XP</Text>
          </View>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: SIDE }}>
        {/* ═══ The championship, when an event is open: its one action ═══ */}
        {eventOpen ? (
          <View style={{ marginTop: 28 }}>
            <SectionHead title={t('Championnat', 'Chanpyona')} live t={t} />
            <ArenaHubPanel variant="arcade" onPractice={onPractice} onDuel={onDuel} />
          </View>
        ) : null}

        {/* ═══ Trois façons de gagner ═══ */}
        <SectionHead title={t('Trois façons de gagner', 'Twa fason pou genyen')} t={t} />
        <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
          <Lane
            tid="cabinet-duel"
            title={t('Défier un ami', 'Defye yon zanmi')}
            sub={t(`${DUEL_ROUND} questions · ${duelMinutes} min · +${DUEL_WIN_XP} XP au gagnant`, `${DUEL_ROUND} kesyon · ${duelMinutes} min · +${DUEL_WIN_XP} XP pou gayan an`)}
            action={t('Lancer un défi', 'Lanse yon defi')}
            a11y={t('Défi d’un ami. Un lien, un gagnant.', 'Defi yon zanmi. Yon lyen, yon gayan.')}
            onPress={() => open('duel')}
          />
          <Lane
            tid="cabinet-board"
            title={t('Dans mon école', 'Nan lekòl mwen')}
            sub={mySchool && ladderShown.length === 0 ? t('Personne n’a encore joué cette semaine.', 'Pèsonn poko jwe semèn sa a.') : !mySchool ? t(`Les ${TEAM_SIZE} meilleurs font le score de l’école.`, `${TEAM_SIZE} pi bon yo fè nòt lekòl la.`) : null}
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
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: me ? fonts.bold : fonts.regular, fontSize: 14, color: C.ink }}>{me ? t('Toi', 'Ou') : e.displayName}</Text>
                      <Text style={[arenaType.num, { fontSize: 13, color: C.ink }]}>{groupDigits(Number(e.xp) || 0)} XP</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Lane>
          <Lane
            tid="cabinet-champ"
            title={t('Représenter mon école', 'Reprezante lekòl mwen')}
            sub={eventOpen ? t('Championnat ouvert', 'Chanpyona ouvè') : t('Toutes les écoles en direct, une soirée par mois.', 'Tout lekòl yo an dirèk, yon swa chak mwa.')}
            live={eventOpen}
            action={eventOpen ? t('Voir', 'Gade') : t('Le championnat', 'Chanpyona a')}
            a11y={t('Championnat. Toutes les écoles, en direct.', 'Chanpyona. Tout lekòl yo, an dirèk.')}
            onPress={() => open('champ')}
          >
            {mySchool ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <SchoolCrest name={mySchool} size={18} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 13, color: C.faint, fontVariant: ['tabular-nums'] }}>
                  <Text style={{ fontFamily: fonts.bold, color: C.ink }}>{mySchool}</Text>
                  {myTeamAll?.qualified && myTeamAll.rank > 0
                    ? ` · #${myTeamAll.rank} ${t(`sur ${qualifiedAll}`, `sou ${qualifiedAll}`)}`
                    : ` · ${t('pas encore dans la course', 'poko nan kous la')}`}
                </Text>
              </View>
            ) : null}
          </Lane>
        </View>

        {/* ═══ Pour t'entraîner ═══ */}
        <SectionHead title={t('Pour t’entraîner', 'Pou antrene')} t={t} />
        <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
          <Lane
            tid="cabinet-story"
            title={story.title}
            sub={story.sub}
            meta={`${stars} / ${MAX_STARS}`}
            metaA11y={t(`${stars} étoiles sur ${MAX_STARS}`, `${stars} zetwal sou ${MAX_STARS}`)}
            action={story.cta}
            onPress={() => open('story')}
          />
          <Lane
            tid="cabinet-quick"
            title={t('Partie rapide', 'Pati rapid')}
            sub={t('10 questions, tout de suite.', '10 kesyon, touswit.')}
            action={t('Jouer', 'Jwe')}
            onPress={() => open('quick')}
          />
          <Lane
            tid="cabinet-room"
            title={t('Tournoi privé', 'Tounwa prive')}
            sub={t('Avec ta classe, par code.', 'Ak klas ou, ak yon kòd.')}
            action={t('Ouvrir', 'Louvri')}
            onPress={() => open('room')}
          />
          <Lane
            tid="cabinet-mini"
            title={t('Mini-jeux', 'Mini jwèt')}
            sub={t('Cinq jeux courts. Bats ton record.', 'Senk ti jwèt. Bat rekò ou.')}
            action={t('Jouer', 'Jwe')}
            onPress={() => open('mini')}
          />
          <Lane
            tid="cabinet-activity"
            title={t('Mon activité', 'Aktivite mwen')}
            sub={t('Équipes, invitations et compétitions', 'Ekip, envitasyon ak konpetisyon')}
            action={t('Ouvrir', 'Louvri')}
            onPress={() => open('activity')}
          />
        </View>

        {/* ═══ The schools, ranked ═══ */}
        {board.ranked.length > 0 || board.forming.length > 0 ? (
          <Standings board={board} myKey={myKey} onAll={() => open('board')} t={t} />
        ) : null}

        <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: C.faint, marginTop: 28 }}>
          {!signedIn
            ? t('Tu peux jouer sans compte. Connecte-toi pour que tes points comptent pour ton école.', 'Ou ka jwe san kont. Konekte pou pwen ou konte pou lekòl ou.')
            : !mySchool
              ? t('Ajoute ton école pour qu’elle entre dans la course.', 'Ajoute lekòl ou pou l antre nan kous la.')
              : t('Chaque partie compte pour ton école. Ramène ta classe.', 'Chak pati konte pou lekòl ou. Mennen klas ou vini.')}
        </Text>
      </View>
    </View>
  );
}

function schoolPlaceLine(s: TeamStanding | null, qualified: number, t: T): string {
  if (!s) return t('Pas encore classée cette semaine', 'Poko klase semèn sa a');
  if (s.qualified && s.rank > 0) return t(`${s.rank}e sur ${qualified} écoles cette semaine`, `${s.rank}yèm sou ${qualified} lekòl semèn sa a`);
  return t(
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} joueurs · il en manque ${s.needed}`,
    `${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} jwè · manke ${s.needed}`,
  );
}

/* ── Pieces ─────────────────────────────────────────────────────────────── */

function TextLink({ label, onPress, accessibilityHint }: { label: string; onPress: () => void; accessibilityHint?: string }) {
  return (
    <PressableScale onPress={onPress} pressedScale={1} hitSlop={10} accessibilityRole="link" accessibilityLabel={label} accessibilityHint={accessibilityHint} style={{ minHeight: 32, justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.signal }}>{label}</Text>
    </PressableScale>
  );
}

function SectionHead({ title, action, onAction, live = false, t }: { title: string; action?: string; onAction?: () => void; live?: boolean; t: T }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 32, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.live }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: C.ink, flexShrink: 1 }}>{title}</Text>
        {live ? <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: C.live }}>{t('Ouvert', 'Louvri')}</Text> : null}
      </View>
      {action && onAction ? <TextLink label={action} onPress={onAction} /> : null}
    </View>
  );
}

/** One hairline row: title, one line, the action as a text link. The whole row presses. */
function Lane({
  tid, title, sub, action, onPress, children, meta, metaA11y, live = false, a11y,
}: {
  /** testID of the pressable (the tests press each destination). */
  tid: string;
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
  return (
    <PressableScale
      testID={tid}
      onPress={onPress}
      pressedScale={1}
      accessibilityRole="button"
      accessibilityLabel={[title, sub, metaA11y, a11y].filter(Boolean).join('. ')}
      accessibilityHint={action}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.hairline }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: C.ink }}>{title}</Text>
        {sub ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            {live ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.live }} /> : null}
            <Text style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: C.faint, fontVariant: ['tabular-nums'] }}>{sub}</Text>
          </View>
        ) : null}
        {children}
      </View>
      {meta ? <Text style={[arenaType.num, { fontSize: 14, color: C.faint, paddingTop: 2 }]}>{meta}</Text> : null}
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: C.signal }}>{action}</Text>
    </PressableScale>
  );
}

/** The schools: qualified ones ranked, the ones forming their five apart and unnumbered. */
function Standings({ board, myKey, onAll, t }: { board: ReturnType<typeof splitPodium>; myKey: string | null; onAll: () => void; t: T }) {
  const ranked = [...board.podium, ...board.rest];
  return (
    <View>
      <SectionHead title={t('Les écoles en tête', 'Lekòl ki an tèt yo')} action={t('Classement complet', 'Tout klasman an')} onAction={onAll} t={t} />
      {ranked.length ? (
        <View accessibilityRole="list" accessibilityLabel={t('Écoles qualifiées', 'Lekòl ki kalifye')} style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
          {ranked.map((s) => {
            const mine = myKey === s.key;
            return (
              <View
                key={s.key}
                accessible
                accessibilityLabel={t(`${s.rank}e : ${s.label}, ${groupDigits(s.teamXp)} XP`, `${s.rank}yèm : ${s.label}, ${groupDigits(s.teamXp)} XP`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.hairline }}
              >
                <Text style={[arenaType.num, { width: 22, color: s.rank === 1 ? C.signal : C.faint }]}>{s.rank}</Text>
                <SchoolCrest name={s.label} size={24} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: mine ? C.signal : C.ink }}>{s.label}</Text>
                <Text style={[arenaType.num, { color: C.ink }]}>{groupDigits(s.teamXp)} XP</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: C.faint, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.hairline }}>
          {t(`Aucune école n’a encore ses ${TEAM_SIZE} joueurs : la première place est à prendre.`, `Poko gen lekòl ki gen ${TEAM_SIZE} jwè li : premye plas la lib.`)}
        </Text>
      )}

      {board.forming.length ? (
        <View style={{ marginTop: 28 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, color: C.ink }}>{t('En formation', 'Ap fòme')}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.faint, marginTop: 2, marginBottom: 10 }}>
            {t(`Pas encore classées : une école compte à partir de ${TEAM_SIZE} joueurs.`, `Poko klase : yon lekòl konte apati ${TEAM_SIZE} jwè.`)}
          </Text>
          <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
            {board.forming.map((s) => (
              <View
                key={s.key}
                accessible
                accessibilityLabel={t(`${s.label}, ${Math.min(s.members, TEAM_SIZE)} joueurs sur ${TEAM_SIZE}, il en manque ${s.needed}`, `${s.label}, ${Math.min(s.members, TEAM_SIZE)} jwè sou ${TEAM_SIZE}, manke ${s.needed}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.hairline }}
              >
                <SchoolCrest name={s.label} size={24} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: myKey === s.key ? C.signal : C.ink }}>{s.label}</Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: C.faint, fontVariant: ['tabular-nums'] }}>
                  {`${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} ${t('joueurs', 'jwè')} · ${t(`il manque ${s.needed}`, `manke ${s.needed}`)}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
