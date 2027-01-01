import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Platform, ActionSheetIOS, Alert, Share } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withSpring, withTiming, withRepeat, withSequence, cancelAnimation } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useReduceMotion } from '../utils/motion';
import { Trophy, Pencil, ShieldCheck, ChevronDown, Share2, Search, X } from 'lucide-react-native';
import { Segmented } from './bd';
import { displaySchoolName } from './arena/schoolName';
import ShareCardCapture, { type ShareCardCaptureHandle } from './share/ShareCardCapture';
import { useLeaderboard, useCollectives } from '../hooks/useLeaderboard';
import { useTrivia } from '../hooks/useTrivia';
import { isValidAlias, getGameRecords } from '../services/leaderboardService';
import { GAMES } from '../data/games';
import { GameArt } from './games/gameArt';
import { weekEndCountdown, RANK_COL } from './leaderboardCountdown';
export { weekEndCountdown, RANK_COL };
import useStore from '../contexts/store';
import { useTheme, typeScale, fonts } from '../theme/theme';
import { arenaBoard as NC } from '../theme/arenaTheme';
import { Avatar as FaceAvatar, SchoolCrest } from './arena/art';
import { aggregateBy, normalizeName, TEAM_SIZE, type GroupField, type GroupRanking, type RaceStanding } from '../../../shared/leaderboardAgg';
import { schoolBoardRace, topWithNeighbours, searchSchools } from '../utils/schoolBoard';
import { tapLight } from '../utils/haptics';
import { logInviteSent } from '../services/referralService';
import ChampionMedallion from './celebration/ChampionMedallion';
import Avatar from './ui/Avatar';
import { useMyAvatar } from '../hooks/useMyAvatar';
import Stagger from './ui/Stagger';
import LeaderboardJoinModal from './LeaderboardJoinModal';
import { Skeleton, SkeletonGroup, InlineError } from './StateViews';
import { useAmbassadorUids } from '../hooks/useAmbassadors';
import { AMBASSADOR_LABEL } from '../../../shared/ambassadors';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';
import BoardCategories from './leaderboard/BoardCategories';

/**
 * Two worlds share this board: the Jeux tab / full Classement page draw it on
 * the Arène's night (`tone="night"`), Home keeps the day look. One context so
 * every row, podium and footer reads the same palette without prop-drilling.
 */
type BoardTone = 'day' | 'night';

/** "12740" → "12 740" (French grouping, tabular). */
const nf = (n: unknown) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const BoardToneContext = createContext<BoardTone>('day');

/** One column grid for every board row (Ted 2026-12-28: "fix the alignment"):
 *  rank 32 right-aligned · 12 · face/crest 36 · 12 · name (flex) · value · chevron 24. */
const G_RANK = 32;
const G_GAP = 12;
const G_FACE = 36;
const G_CHEV = 24;

function useBoard() {
  const theme = useTheme();
  const tone = useContext(BoardToneContext);
  // Boards (2026-12-27): both tones are the website's light board — hairline
  // rows, plain tabular ranks, no card around the list. `night` stays as a
  // flag (it picks the generated arena faces) but the palette is the theme's.
  const cardSurface = { backgroundColor: 'transparent', borderRadius: CORNER, borderWidth: 0 };
  if (tone === 'night') {
    return { ...theme, cardSurface, night: true as const };
  }
  return { ...theme, cardSurface, night: false as const };
}

/** A student's face: the generated arena face on the night, the app avatar by day. */
function BoardAvatar({ entry, size }: { entry: any; size: number }) {
  const { night, colors } = useBoard();
  const myUid = useStore((s) => s.user?.uid);
  const mine = useMyAvatar();
  const seed = entry.id || entry.uid || entry.displayName || '';
  // The chosen avatar travels on the public entry; the student's own row reads
  // their fresh copy (the entry can lag a save by one propagation).
  const own = !!myUid && seed === myUid && !mine.loading;
  const config: string | null = own ? mine.avatar : (typeof entry.avatar === 'string' ? entry.avatar : null);
  // Full board: every face sits on the same quiet surface disc (no per-student
  // tinted backdrops), so the column reads as one list.
  if (night) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: colors.surface }}>
        <FaceAvatar seed={seed} config={config} size={size} framed={false} />
      </View>
    );
  }
  return <Avatar name={entry.displayName || ''} uri={entry.photoURL || entry.picture || null} seed={seed} config={config} size={size} />;
}



/**
 * The rank: a plain tabular numeral (Boards). Both modes set the top three
 * in ink (semibold) and the rest grey.
 */

function RankChip({ rank, quiet = false }: { rank: number; quiet?: boolean }) {
  const { colors } = useBoard();
  // Home compact keeps its 28pt left-aligned column; the full board uses the grid.
  return (
    <View style={{ width: quiet ? 28 : G_RANK, marginRight: G_GAP, alignItems: quiet ? 'flex-start' : 'flex-end' }}>
      <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: rank >= 1 && rank <= 3 ? colors.ink : colors.faint, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.3}>{rank}</Text>
    </View>
  );
}

function EntryRow({ entry, isMe, compact = false, delta = 0 }: { entry: any; isMe: boolean; compact?: boolean; delta?: number }) {
  const { colors, night } = useBoard();
  const { language } = useStore();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const rawName = String(entry.displayName || '').trim();
  // Full board: a one-letter alias reads as "Élève L." (compact keeps the raw alias).
  const name = !rawName
    ? t('Élève', 'Elèv')
    : !compact && rawName.length === 1
      ? t(`Élève ${rawName.toUpperCase()}.`, `Elèv ${rawName.toUpperCase()}.`)
      : rawName;
  const ambassador = useAmbassadorUids().has(entry.id || entry.uid || '');
  // One grouped label so VoiceOver reads "Rang 3, Sandra, 215 XP" as a single
  // unit rather than three disjoint bits (rank chip · name · number · "XP").
  const deltaLabel = delta > 0
    ? t(`, en hausse de ${delta}`, `, monte ${delta}`)
    : delta < 0
      ? t(`, en baisse de ${-delta}`, `, desann ${-delta}`)
      : '';
  const rowLabel = `${t('Rang', 'Ran')} ${entry.rank}, ${name}${isMe ? t(' (toi)', ' (ou)') : ''}${ambassador ? `, ${t(AMBASSADOR_LABEL.fr, AMBASSADOR_LABEL.ht)}` : ''}, ${entry.xp ?? 0} XP${deltaLabel}`;
  // Only the leader's numeral is gold — the one place on the board that is won.
  const xpColor = colors.ink;

  return (
    <View
      accessible
      accessibilityLabel={rowLabel}
      // Rows are plain inside the card; YOUR row is a tonal wash, never an
      // outline (no rings, no hairlines).
      // A hairline row; YOUR row's name is in ink blue (website .is-mine).
      style={{
        // r11: rank, face and XP are vertically centred on the row (Home and
        // Classement alike); the name and its one-line school stack in the middle.
        // Direction A (Ted: "a lot of horizontal lines, not premium"): no rules,
        // rhythm from spacing alone.
        flexDirection: 'row', alignItems: 'center', paddingVertical: compact ? 8 : 10, minHeight: compact ? (!entry.school ? 48 : 60) : 56,
      }}
    >
      <RankChip rank={Number(entry.rank) || 0} quiet={compact} />

      {/* Face — the generated arena face on the night, never bare initials. */}
      <View style={{ width: compact ? 32 : G_FACE, marginRight: G_GAP, alignItems: 'center' }}>
        <BoardAvatar entry={entry} size={compact ? 32 : G_FACE} />
      </View>

      {/* Name (+ movement) over the school, one line each. */}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flexShrink: 1, minWidth: 0, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: isMe ? colors.azure : colors.ink }} numberOfLines={1}>
            {name}
            {isMe ? t(' (toi)', ' (ou)') : ''}
            {ambassador ? <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: night ? NC.inkSoft : colors.azure }}>{`  ${t(AMBASSADOR_LABEL.fr, AMBASSADOR_LABEL.ht)}`}</Text> : null}
          </Text>

          {/* Day-over-day movement — colour plus direction glyph, never colour alone. */}
          {delta !== 0 && (
            <Text
              style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 22, marginLeft: 8, color: delta > 0 ? colors.success : colors.danger }}
              maxFontSizeMultiplier={1.3}
            >
              {delta > 0 ? `▲${delta}` : `▼${-delta}`}
            </Text>
          )}
        </View>
        {entry.school ? (
          // R7 (item 14): never cut a school mid-word on the full board: up to two lines.
          <Text style={{ fontFamily: fonts.regular, fontSize: compact ? 15 : 13, lineHeight: compact ? 20 : 18, color: colors.muted, marginTop: 1 }} numberOfLines={compact ? 1 : 2} ellipsizeMode="tail">
            {displaySchoolName(entry.school)}
          </Text>
        ) : null}
      </View>

      {/* XP — r11: semibold tabular number + muted regular "XP", in both places
          (Home compact and Classement), centred on the row. */}
      <Text style={{ marginLeft: 12, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: xpColor, fontVariant: ['tabular-nums'], textAlign: 'right' }} maxFontSizeMultiplier={1.3}>
        {nf(entry.xp)} <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>XP</Text>
      </Text>
    </View>
  );
}

/** A ranked collective (school/city) with tap-to-expand member drill-down. */
function GroupRow({
  group, isMine, open, onToggle, myUid, field, school,
}: {
  /** The school race standing: the row then shows its place and best-five score. */
  school?: { place: number; score: number; note?: string };
  group: GroupRanking;
  isMine: boolean;
  open: boolean;
  onToggle: () => void;
  myUid?: string;
  field: GroupField;
}) {
  const { colors } = useBoard();
  const { language } = useStore();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const memberWord = group.members === 1 ? t('élève', 'elèv') : t('élèves', 'elèv');
  const label = field === 'school' ? displaySchoolName(group.label) : group.label;
  const rank = school ? school.place : group.rank;
  const score = school ? school.score : group.totalXp;
  const sub = school ? school.note : `${group.members} ${memberWord} / ${t('moy.', 'mwayèn')} ${nf(group.avgXp)} XP`;
  // A school's score is its best five, so the drill-down lists those five.
  const shown = school ? [...group.topMembers].sort((a, b) => b.xp - a.xp).slice(0, TEAM_SIZE) : group.topMembers;
  return (
    <View>
      <TouchableOpacity
        onPress={onToggle}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={school
          ? `${t('Rang', 'Ran')} ${rank}, ${label}${isMine ? t(' (toi)', ' (ou)') : ''}, ${score} XP${school.note ? `, ${school.note}` : ''}`
          : `${t('Rang', 'Ran')} ${rank}, ${label}, ${score} XP, ${group.members} ${memberWord}`}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, minHeight: 56 }}
      >
        <RankChip rank={rank} />
        {/* Schools wear their crest; cities and departments keep the column empty so names align. */}
        <View style={{ width: G_FACE, marginRight: G_GAP, alignItems: 'center' }}>
          {field === 'school' ? <SchoolCrest name={group.label} size={32} shape="heater" /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, marginRight: G_GAP }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: isMine ? colors.azure : colors.ink }} numberOfLines={2}>
            {label}{isMine ? t(' (toi)', ' (ou)') : ''}
          </Text>
          {sub ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'], textAlign: 'right' }}>
          {nf(score)}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}> XP</Text>
        </Text>
        <View style={{ width: G_CHEV, alignItems: 'flex-end' }}>
          <Icon as={ChevronDown} size="md" color={colors.faint} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>
      </TouchableOpacity>
      {open && (
        <View style={{ paddingBottom: 8 }}>
          {shown.map((m, i) => {
            const isMe = m.uid === myUid;
            return (
              <View key={m.uid || i} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
                {/* Same columns as the school row: a smaller grey rank, the face in the crest column. */}
                <View style={{ width: G_RANK, marginRight: G_GAP, alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.faint, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
                </View>
                <View style={{ width: G_FACE, marginRight: G_GAP, alignItems: 'center' }}>
                  <BoardAvatar entry={{ id: m.uid, displayName: m.displayName, avatar: m.avatar }} size={28} />
                </View>
                <Text numberOfLines={1} style={{ flex: 1, marginRight: G_GAP, fontFamily: fonts.medium, fontSize: 15, color: isMe ? colors.azure : colors.ink }}>
                  {m.displayName || t('Élève', 'Elèv')}{isMe ? t(' (toi)', ' (ou)') : ''}
                </Text>
                <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'], textAlign: 'right' }}>
                  {nf(m.xp)}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}> XP</Text>
                </Text>
                <View style={{ width: G_CHEV }} />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** "2/5 joueurs" for a school still short of a team; nothing once it has five. */
function playersShort(s: RaceStanding, t: (fr: string, ht: string) => string): string | undefined {
  return s.qualified ? undefined : `${s.members}/${TEAM_SIZE} ${t('joueurs', 'jwè')}`;
}

/** Ordinal place wording, so the medal state is never conveyed by colour alone. */
function placeLabel(rank: number, t: (fr: string, ht: string) => string): string {
  if (rank === 1) return t('1re place', '1ye plas');
  if (rank === 2) return t('2e place', '2yèm plas');
  if (rank === 3) return t('3e place', '3yèm plas');
  return `${t('Rang', 'Ran')} ${rank}`;
}

/**
 * The Classement's signature: an animated three-step podium (Ted 2026-12-28,
 * "more premium, like a podium… well animated"). 2nd · 1st · 3rd on soft ink
 * gradient pedestals with the place engraved, a ringed face (gold / silver /
 * bronze rings, no stars), the name and the XP. Empty places are ghosted
 * "À prendre" steps. Motion (transform + opacity only, re-run on `playKey`):
 * pedestals rise 3rd → 2nd → 1st, faces drop in with a small overshoot, XP
 * counts up. Reduce Motion → everything at rest, no motion.
 */
type PodiumItem = { key: string; rank: 1 | 2 | 3; name: string; xp: number; face: React.ReactNode; isMe?: boolean; unit?: string; note?: string };

const PODIUM_GEO = {
  1: { ped: 72, face: 64, ring: '#E8B931', grad: ['#D6E2F5', '#BFD0EC'] as const, dark: ['#22345A', '#1A2A4A'] as const, delay: 240 },
  2: { ped: 52, face: 56, ring: '#A7B0BE', grad: ['#E6ECF5', '#D5DEEB'] as const, dark: ['#1C2840', '#172236'] as const, delay: 120 },
  3: { ped: 40, face: 56, ring: '#C98A5B', grad: ['#E6ECF5', '#D5DEEB'] as const, dark: ['#1C2840', '#172236'] as const, delay: 0 },
};
/** Arène gold: the empty seats' dashed ring. */
const SEAT_GOLD = '#E5B450';

/** An empty seat: a dashed gold circle with its place, softly breathing (still under Reduce Motion). */
function EmptySeat({ size, place, reduce }: { size: number; place: 1 | 2 | 3; reduce: boolean }) {
  const { colors } = useBoard();
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduce) { k.value = 0; return undefined; }
    // Each seat breathes on its own phase so the three never pulse in lockstep.
    k.value = withDelay(place * 260, withRepeat(withSequence(withTiming(1, { duration: 1300 }), withTiming(0, { duration: 1300 })), -1, false));
    return () => cancelAnimation(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  const st = useAnimatedStyle(() => ({ opacity: 0.6 + 0.4 * k.value, transform: [{ scale: 0.96 + 0.04 * k.value }] }));
  return (
    <Animated.View testID={`podium-seat-${place}`} style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: SEAT_GOLD, alignItems: 'center', justifyContent: 'center' }, st]}>
      <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{place}</Text>
    </Animated.View>
  );
}

function useCountUp(target: number, playKey: string, delay: number, reduce: boolean): number {
  const [v, setV] = useState(reduce ? target : 0);
  useEffect(() => {
    if (reduce) { setV(target); return undefined; }
    setV(0);
    let raf = 0;
    const start = Date.now() + delay + 200;
    const tick = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - start) / 600));
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, target, reduce]);
  return v;
}

function PodiumStep({ item, place, playKey, t }: { item: PodiumItem | null; place: 1 | 2 | 3; playKey: string; t: (fr: string, ht: string) => string }) {
  const { colors, isDark } = useBoard();
  const reduce = useReduceMotion();
  const g = PODIUM_GEO[place];
  const rise = useSharedValue(reduce ? 0 : g.ped);
  const drop = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { rise.value = 0; drop.value = 1; return; }
    rise.value = g.ped;
    drop.value = 0;
    rise.value = withDelay(g.delay, withSpring(0, { damping: 14, stiffness: 140, mass: 0.8 }));
    drop.value = withDelay(g.delay + 160, withSpring(1, { damping: 9, stiffness: 170, mass: 0.7 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, reduce]);
  const pedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));
  const faceStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.value * 1.4),
    transform: [{ translateY: (1 - drop.value) * -14 }, { scale: 0.7 + 0.3 * drop.value }],
  }));
  const xp = useCountUp(item?.xp ?? 0, playKey, g.delay, reduce);
  const ghost = !item;
  return (
    <View
      accessible
      accessibilityLabel={ghost ? `${placeLabel(place, t)}, ${t('à prendre', 'pou pran')}` : `${placeLabel(place, t)}, ${item!.name}${item!.isMe ? t(' (toi)', ' (ou)') : ''}, ${item!.xp} ${item!.unit ?? 'XP'}${item!.note ? `, ${item!.note}` : ''}`}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}
    >
      <Animated.View style={[{ alignItems: 'center' }, faceStyle]}>
        {ghost ? (
          <EmptySeat size={g.face - 8} place={place} reduce={reduce} />
        ) : (
          <View style={{ width: g.face + 6, height: g.face + 6, borderRadius: (g.face + 6) / 2, borderWidth: 2, borderColor: g.ring, alignItems: 'center', justifyContent: 'center' }}>
            {item!.face}
          </View>
        )}
        <Text numberOfLines={2} style={{ marginTop: 6, maxWidth: 112, minHeight: 19, textAlign: 'center', fontFamily: ghost ? fonts.regular : fonts.heading, fontSize: ghost ? 13 : 15, lineHeight: 19, color: ghost ? colors.muted : item!.isMe ? colors.azure : colors.ink }}>
          {ghost ? t('À prendre', 'Pou pran') : item!.name}
        </Text>
        {!ghost ? (
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.2}>
            {nf(xp)}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{` ${item!.unit ?? 'XP'}`}</Text>
          </Text>
        ) : null}
        {item?.note ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.2}>{item.note}</Text>
        ) : null}
      </Animated.View>
      {/* The pedestal rises from below a clip line (transform only). */}
      <View style={{ width: '100%', height: g.ped, marginTop: 8, overflow: 'hidden' }}>
        <Animated.View style={[{ flex: 1 }, pedStyle]}>
          {ghost ? (
            // A step still to take: the quiet surface, its place in muted ink (no dashed box).
            <View style={{ flex: 1, marginHorizontal: 4, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, backgroundColor: place === 1 ? colors.surfaceAlt : colors.surface, alignItems: 'center', paddingTop: 8 }}>
              <Text style={{ fontFamily: fonts.numeral, fontSize: 22, color: place === 1 ? colors.ink : colors.faint }}>{place}</Text>
            </View>
          ) : (
            <LinearGradient colors={isDark ? g.dark : g.grad} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ flex: 1, marginHorizontal: 4, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, alignItems: 'center', paddingTop: 8 }}>
              <Text style={{ fontFamily: fonts.numeral, fontSize: 22, color: place === 1 ? colors.azure : isDark ? colors.muted : '#5B6B85' }}>{place}</Text>
            </LinearGradient>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

function AnimatedPodium({ items, playKey, t }: { items: PodiumItem[]; playKey: string; t: (fr: string, ht: string) => string }) {
  const { colors } = useBoard();
  const at = (r: 1 | 2 | 3) => items.find((i) => i.rank === r) ?? null;
  return (
    <View style={{ paddingTop: 4, paddingBottom: 16 }}>
    <View accessibilityRole="list" style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <PodiumStep item={at(2)} place={2} playKey={playKey} t={t} />
      <PodiumStep item={at(1)} place={1} playKey={playKey} t={t} />
      <PodiumStep item={at(3)} place={3} playKey={playKey} t={t} />
    </View>
    {/* The ground the steps stand on. */}
    <View style={{ height: 2, borderRadius: 1, backgroundColor: colors.border }} />
    </View>
  );
}

/** Navy of the Arène (the compact "Jouer une partie"). */
const ARENA_NAVY = '#142440';

/**
 * A board with a free podium seat (Stitch 5, Ted 2026-12-29: "premium and well
 * animated even when empty"): the invitation and a compact navy "Jouer une
 * partie", your own row sliding up, and faded rows 4–6 shimmering where the
 * list will be. Nothing here is a number we do not have.
 */
function SparseBoard({ filled, me, onPlay, playKey, t }: {
  /** Podium seats taken (0–3). */
  filled: number;
  /** Your row: null for guests; rank/xp null while you are not on this board. */
  me: { name: string; rank: number | null; xp: number | null; face?: React.ReactNode } | null;
  onPlay?: () => void;
  playKey: string;
  t: (fr: string, ht: string) => string;
}) {
  const { colors, isDark } = useBoard();
  const reduce = useReduceMotion();
  const rise = useSharedValue(reduce ? 1 : 0);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduce) { rise.value = 1; glow.value = 0; return undefined; }
    rise.value = 0;
    rise.value = withDelay(520, withSpring(1, { damping: 18, stiffness: 160, mass: 0.9 }));
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 1100 }), withTiming(0, { duration: 1100 })), -1, false);
    return () => cancelAnimation(glow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, reduce]);
  const meStyle = useAnimatedStyle(() => ({ opacity: rise.value, transform: [{ translateY: (1 - rise.value) * 28 }] }));
  const shimmer = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * glow.value }));
  const seat = filled + 1;
  const line = filled === 0
    ? t('Sois le premier cette semaine', 'Se ou ki premye semèn sa a')
    : t(`La ${seat}e place est à prendre`, `${seat}yèm plas la pou pran`);
  const skeleton = [4, 5, 6];
  return (
    <View testID="board-sparse">
      {filled < 3 ? (
        <View style={{ alignItems: 'center', marginTop: 8 }}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>{line}</Text>
          {onPlay ? (
            <TouchableOpacity
              testID="board-play"
              onPress={() => { tapLight(); onPlay(); }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={t('Jouer une partie', 'Jwe yon pati')}
              style={{ marginTop: 12, minHeight: 44, paddingHorizontal: 24, borderRadius: CORNER, backgroundColor: isDark ? colors.azureFill : ARENA_NAVY, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: '#FFFFFF' }}>{t('Jouer une partie', 'Jwe yon pati')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      {me ? (
        <Animated.View
          testID="board-me"
          accessible
          accessibilityLabel={me.rank ? `${t('Toi', 'Ou')}, ${t('rang', 'ran')} ${me.rank}, ${me.xp ?? 0} XP` : `${t('Toi', 'Ou')}, ${t('pas encore classé', 'poko klase')}`}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: G_GAP, marginTop: 20, minHeight: 64, paddingHorizontal: 16, borderRadius: CORNER, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }, meStyle]}
        >
          {me.face ?? (
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.azureSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.azure }}>{(me.name || 'T').charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink }}>{t('Toi', 'Ou')}</Text>
            <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {me.rank ? `${me.rank === 1 ? t('1er', '1ye') : `${me.rank}e`} / ${nf(me.xp)} XP` : t('Pas encore classé', 'Poko klase')}
            </Text>
          </View>
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: me.rank ? colors.ink : colors.faint, fontVariant: ['tabular-nums'] }}>{me.rank ?? '–'}</Text>
        </Animated.View>
      ) : null}
      {/* Where the list will be: rows 4–6, fading out, breathing together. */}
      <Animated.View testID="board-skeleton" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ marginTop: 12, gap: 8 }, shimmer]}>
        {skeleton.map((r, i) => (
          <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: G_GAP, minHeight: 56, paddingHorizontal: 16, borderRadius: CORNER, borderWidth: 1, borderColor: colors.border, opacity: 1 - i * 0.32 }}>
            <Text style={{ width: 16, fontFamily: fonts.heading, fontSize: 15, color: colors.faint, fontVariant: ['tabular-nums'] }}>{r}</Text>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface }} />
            <View style={{ flex: 1, height: 10, maxWidth: 150 - i * 20, borderRadius: 5, backgroundColor: colors.surface }} />
            <View style={{ marginLeft: 'auto', width: 48, height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

/** A city / department has no crest: its initial on a tonal disc. */
function InitialDisc({ label, size }: { label: string; size: number }) {
  const { colors } = useBoard();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.numeral, fontSize: Math.round(size * 0.4), color: colors.azure }}>{(label || '?').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/**
 * "Par jeu" (replaces the old Records tab): pick a game from a row of its
 * icons, see who holds its record and your own best. Only the record holder is
 * stored per game (leaderboards/records), so that is what is shown.
 */
function GameBoard() {
  const { colors } = useBoard();
  const language = useStore((s) => s.language);
  const user = useStore((s) => s.user);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { profile } = useTrivia();
  const highScores: Record<string, number> = (profile as any)?.games?.highScores || {};
  const games = GAMES.filter((g) => g.id !== 'trivia');
  const [gameId, setGameId] = useState(games[0]?.id ?? '');
  const [records, setRecords] = useState<Record<string, { score: number; displayName: string; uid?: string; avatar?: string }>>({});
  const [loading, setLoading] = useState(true);
  const shareRef = useRef<ShareCardCaptureHandle>(null);
  useEffect(() => {
    let alive = true;
    getGameRecords().then((r: any) => { if (alive) setRecords(r || {}); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  const g = games.find((x) => x.id === gameId) ?? games[0];
  if (!g) return null;
  const name = language === 'ht' ? g.nameHt : g.name;
  const rec = records[g.id];
  const mine = highScores[g.id];
  const isHolder = !!rec?.uid && !!user?.uid && rec.uid === user.uid;
  return (
    <View>
      <ShareCardCapture ref={shareRef} />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 20 }}>
        {games.map((x) => {
          const on = x.id === g.id;
          return (
            <TouchableOpacity
              key={x.id}
              testID={`board-game-${x.id}`}
              onPress={() => { if (!on) { tapLight(); setGameId(x.id); } }}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={language === 'ht' ? x.nameHt : x.name}
              style={{ padding: 3, borderRadius: CORNER, borderWidth: 2, borderColor: on ? colors.azure : 'transparent', opacity: on ? 1 : 0.7 }}
            >
              <GameArt gameId={x.id} size={44} />
            </TouchableOpacity>
          );
        })}
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink, marginBottom: 12 }}>{name}</Text>
      {/* Only the record holder is stored per game: they take the top step, the others stay to take. */}
      <AnimatedPodium
        playKey={`game-${g.id}-${loading ? 'l' : 'r'}`}
        t={t}
        items={rec ? [{ key: rec.uid || rec.displayName, rank: 1, name: `${rec.displayName}`, xp: Number(rec.score) || 0, unit: 'pts', isMe: isHolder, face: <BoardAvatar entry={{ id: rec.uid, displayName: rec.displayName, avatar: rec.avatar }} size={64} /> }] : []}
      />
      {isHolder ? (
        <TouchableOpacity
          onPress={() => shareRef.current?.share({ mode: 'rank', subject: g.name, scoreLabel: `${rec!.score}`, holder: rec!.displayName })}
          accessibilityRole="button"
          accessibilityLabel={t('Partager mon record', 'Pataje rekò mwen')}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44 }}
        >
          <Icon as={Share2} color={colors.azure} size="md" />
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure }}>{t('Partager mon record', 'Pataje rekò mwen')}</Text>
        </TouchableOpacity>
      ) : null}
      {mine != null ? (
        <View accessible accessibilityLabel={t(`Ton record : ${mine}`, `Rekò pa w : ${mine}`)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
          <View style={{ width: G_RANK + G_GAP + G_FACE + G_GAP }} />
          <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{t('Ton record', 'Rekò pa w')}</Text>
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>{nf(mine)}</Text>
        </View>
      ) : null}
    </View>
  );
}

export type BoardPeriod = 'week' | 'all';
export type BoardScope = 'national' | 'school' | 'city' | 'department' | 'game';

interface LeaderboardProps {
  compact?: boolean;
  maxRows?: number;
  /** Notifies the host screen of tab changes (e.g. to show/hide its sticky "you" bar). */
  onViewChange?: (view: { period: BoardPeriod; scope: BoardScope }) => void;
  /** 'night' on the Jeux tab / Classement page; 'day' (default) on Home. */
  tone?: BoardTone;
  /** The scope to open on ("Par jeu" replaces the old Records tab). */
  initialScope?: BoardScope;
  /** "Jouer une partie" under a podium with a free seat (hidden when absent). */
  onPlay?: () => void;
}

export default function Leaderboard({ tone = 'day', ...rest }: LeaderboardProps) {
  return (
    <BoardToneContext.Provider value={tone}>
      <BoardBody {...rest} />
    </BoardToneContext.Provider>
  );
}

function BoardBody({ compact = false, maxRows = 10, onViewChange, initialScope = 'national', onPlay }: Omit<LeaderboardProps, 'tone'>) {
  const { language, toggleAuthModal } = useStore();
  const { colors, cardSurface, night } = useBoard();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const shareRef = useRef<ShareCardCaptureHandle>(null);
  const [period, setPeriod] = useState<BoardPeriod>('week');
  const [scope, setScope] = useState<BoardScope>(initialScope);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const { entries, myEntry, myRank, isLoading, isError, refetch, showingLastWeek, deltas } = useLeaderboard(maxRows, compact ? 'week' : period);
  const { profile, isAuthed } = useTrivia();
  const [showJoin, setShowJoin] = useState(false);
  const myUid = myEntry?.id;

  const optedIn = !!profile?.leaderboard?.optedIn;
  // Opted in but no usable pseudo → hidden from the board; prompt to fix.
  const needsAlias = optedIn && !isValidAlias(profile?.leaderboard?.displayName);
  const mySchool = profile?.leaderboard?.school || null;
  const myCity = profile?.leaderboard?.city || null;
  const myDepartment = profile?.leaderboard?.department || null;

  const displayList = entries.slice(0, maxRows);
  const user = useStore((st: any) => st.user);
  // Your own row for a sparse board (signed in only): your place when on this board.
  const meRow = isAuthed && user?.uid
    ? { name: String((myEntry as any)?.displayName || user?.name || ''), rank: myEntry && myRank ? Number(myRank) : null, xp: myEntry ? Number((myEntry as any).xp) || 0 : null, face: myEntry ? <BoardAvatar entry={myEntry} size={40} /> : undefined }
    : null;

  // École / Ville are collective boards (schools/cities ranked by total member
  // XP); National stays individual. Compact widget is always the national board.
  const collectiveField: GroupField | null =
    !compact && scope === 'school' ? 'school' : !compact && scope === 'city' ? 'city' : !compact && scope === 'department' ? 'department' : null;

  // Exhaustive ranking from the server (counts every learner, not just the
  // fetched top-N). Only queried when a collective tab is open; falls back to a
  // local aggregate over the fetched entries if the endpoint is unreachable.
  const { groups: serverGroups, isLoading: collLoading } = useCollectives(
    collectiveField || 'school',
    compact ? 'week' : period,
    !!collectiveField,
  );
  const groups = useMemo(() => {
    if (!collectiveField) return [];
    return serverGroups.length ? serverGroups : aggregateBy(entries, collectiveField, 50);
  }, [collectiveField, serverGroups, entries]);
  // École ranks by the school race (best five), not by total XP. While the
  // server is still answering, nothing is ranked from the partial local list.
  const isSchool = collectiveField === 'school';
  const { race, partial } = useMemo(
    () => (isSchool && !(collLoading && !serverGroups.length)
      ? schoolBoardRace(serverGroups, () => aggregateBy(entries, 'school', 50))
      : { race: [] as RaceStanding[], partial: false }),
    [isSchool, collLoading, serverGroups, entries],
  );
  const groupCount = isSchool ? race.length : groups.length;
  const myGroupKey = useMemo(() => {
    if (!collectiveField) return null;
    const mine = collectiveField === 'school' ? mySchool : collectiveField === 'city' ? myCity : myDepartment;
    return mine ? normalizeName(mine) : null;
  }, [collectiveField, mySchool, myCity, myDepartment]);

  const changePeriod = (next: BoardPeriod) => {
    setPeriod(next);
    onViewChange?.({ period: next, scope });
  };

  const changeScope = (next: BoardScope) => {
    setScope(next);
    setExpandedKey(null);
    setQuery('');
    onViewChange?.({ period, scope: next });
  };

  const cardStyle = { ...cardSurface, padding: 0 };

  const joinFooter = isAuthed && !compact && (
    <>
      {needsAlias ? (
        <TouchableOpacity accessibilityRole="button"
          onPress={() => setShowJoin(true)}
          activeOpacity={0.85}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, padding: 12, borderRadius: CORNER, backgroundColor: colors.warnSoft }}
        >
          <Icon as={Pencil} size="sm" color={colors.warnInk} />
          <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 13, color: colors.warnInk }}>
            {t(
              'Il te manque un pseudo. Choisis-en un pour apparaître.',
              'Ou manke yon ti non. Chwazi youn pou parèt.',
            )}
          </Text>
        </TouchableOpacity>
      ) : optedIn ? (
        <TouchableOpacity accessibilityRole="button"
          onPress={() => setShowJoin(true)}
          activeOpacity={0.7}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'center', minHeight: 44 }}
        >
          <Icon as={Pencil} size="xs" color={colors.muted} />
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.muted }}>
            {t('Modifier mon pseudo, mon école ou ma ville', 'Chanje ti non, lekòl oswa vil mwen')}
          </Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity accessibilityRole="button"
          onPress={() => setShowJoin(true)}
          activeOpacity={0.85}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, minHeight: 48, borderRadius: CORNER, backgroundColor: colors.azureFill }}
        >
          <Icon as={ShieldCheck} size="sm" color="#fff" />
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 15 }}>
            {t('Rejoindre le classement', 'Antre nan klasman')}
          </Text>
        </TouchableOpacity>
      )}
      <LeaderboardJoinModal visible={showJoin} onClose={() => setShowJoin(false)} />
    </>
  );

  // Signed-out: no in-board button any more — the host screen pins
  // "Créer un compte" + "Se connecter" in a bd BottomAction (round 6).

  // Being №1 is the peak moment on this screen, and until now it produced no
  // artifact — the student had nothing to post. The champion card is a
  // ready-to-share 1080×1920 PNG with the referral code and @edlightacademy
  // baked in, so a victory post is also an invite.
  const scopeLabel = scope === 'school'
    ? t('Champion de mon école', 'Chanpyon lekòl mwen')
    : scope === 'city'
      ? t('Champion de ma ville', 'Chanpyon vil mwen')
      : scope === 'department'
        ? t('Champion de mon département', 'Chanpyon depatman mwen')
        : t('Champion national', 'Chanpyon nasyonal');

  const championBanner = !compact && myRank === 1 && myEntry && (
    <TouchableOpacity
      onPress={() => {
        tapLight();
        logInviteSent('champion');
        shareRef.current?.share({
          mode: 'champion',
          name: (myEntry as any).displayName || t('Élève', 'Elèv'),
          scope: scopeLabel,
          scoreLabel: `${(myEntry as any).xp ?? 0} XP`,
          period: period === 'all' ? t('Tous les temps', 'Tout tan') : t('Cette semaine', 'Semèn sa a'),
        });
      }}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={t('Partager ma victoire', 'Pataje viktwa mwen')}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: colors.surface,
        paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12,
      }}
    >
      {/* Animated here, unlike on the share card: this is the moment the
          student LEARNS they are champion, so the medallion assembles. */}
      <ChampionMedallion size={40} animate playKey={`${scope}-${period}-${myRank}`} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>
          {t('Tu es N°1 !', 'Ou se N°1 !')}
        </Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>
          {t('Partage ta victoire en story', 'Pataje viktwa w nan istwa')}
        </Text>
      </View>
      <Icon as={Share2} color={colors.azure} size="md" />
    </TouchableOpacity>
  );

  const scopeName = (k: BoardScope) => (k === 'school' ? t('École', 'Lekòl') : k === 'city' ? t('Ville', 'Vil') : k === 'department' ? t('Département', 'Depatman') : k === 'game' ? t('Par jeu', 'Pa jwèt') : t('National', 'Nasyonal'));
  const SCOPES: BoardScope[] = ['national', 'school', 'city', 'department', 'game'];
  const openScopeMenu = () => {
    tapLight();
    const labels = SCOPES.map(scopeName);
    const pick = (i: number) => { const k = SCOPES[i]; if (k && k !== scope) changeScope(k); };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...labels, t('Annuler', 'Anile')], cancelButtonIndex: labels.length, title: t('Classement', 'Klasman') },
        (i) => { if (i < labels.length) pick(i); },
      );
    } else {
      Alert.alert(t('Classement', 'Klasman'), undefined, [
        ...labels.map((l, i) => ({ text: l, onPress: () => pick(i) })),
        { text: t('Annuler', 'Anile'), style: 'cancel' as const },
      ]);
    }
  };

  const header = !compact && (
    <>
      <ShareCardCapture ref={shareRef} />
      {championBanner}
      {/* One control row (Stitch 5): the scope as a bordered menu button on the left;
          "Semaine / Total" as text tabs on the right with the countdown under them. */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginTop: 4, marginBottom: 16 }}>
        <TouchableOpacity
          testID="board-scope-menu"
          onPress={openScopeMenu}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={t(`Classement : ${scopeName(scope)}. Changer`, `Klasman : ${scopeName(scope)}. Chanje`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, marginTop: 2, paddingLeft: 14, paddingRight: 10, borderRadius: CORNER, backgroundColor: colors.surface }}
        >
          {/* R7 (item 3): a FILLED picker, no outline. */}
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink }}>{scopeName(scope)}</Text>
          <Icon as={ChevronDown} size="sm" color={colors.ink} />
        </TouchableOpacity>
        {scope !== 'game' ? (
          <View style={{ alignItems: 'flex-end' }}>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
              {([
                { key: 'week' as BoardPeriod, label: t('Semaine', 'Semèn') },
                { key: 'all' as BoardPeriod, label: t('Total', 'Total') },
              ]).map((o, i) => {
                const on = o.key === period;
                return (
                  <React.Fragment key={o.key}>
                    {i > 0 ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.faint, marginHorizontal: 8 }}>/</Text> : null}
                    <TouchableOpacity
                      testID={`board-period-${o.key}`}
                      onPress={() => { if (!on) { tapLight(); changePeriod(o.key); } }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Text style={{ fontFamily: on ? fonts.heading : fonts.regular, fontSize: 15, color: on ? colors.azure : colors.muted }}>{o.label}</Text>
                    </TouchableOpacity>
                  </React.Fragment>
                );
              })}
            </View>
            <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.3}>
              {period === 'all' ? t('Depuis le début', 'Depi kòmansman') : showingLastWeek ? t('Semaine dernière', 'Semèn pase') : weekEndCountdown(t)}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );

  if (!compact && scope === 'game') {
    return (
      <View style={cardStyle}>
        {header}
        <GameBoard />
      </View>
    );
  }

  if (isLoading) {
    // Rank rows shaped like the real ones (badge · avatar · name · XP) so the
    // card keeps its height when the board arrives.
    return (
      // Design pass 12-28: one group so the rows pulse together (opacity, no sweep).
      <SkeletonGroup style={cardStyle} label={t('Chargement du classement…', 'Klasman an ap chaje…')}>
        {Array.from({ length: Math.min(maxRows, 5) }).map((_, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <Skeleton width={36} height={36} radius={10} />
            <Skeleton width={36} height={36} radius={18} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="60%" height={14} />
              <Skeleton width="30%" height={11} />
            </View>
            <Skeleton width={48} height={14} />
          </View>
        ))}
      </SkeletonGroup>
    );
  }

  // A failed fetch is not an empty board: say so and offer a retry, so a
  // network blip never reads as "nobody has played yet".
  if (isError && displayList.length === 0) {
    return (
      <View style={cardStyle}>
        {header}
        <InlineError
          message={t('Le classement n’a pas pu être chargé.', 'Klasman an pa t ka chaje.')}
          onRetry={() => { void refetch(); }}
        />
      </View>
    );
  }

  if (displayList.length === 0) {
    return (
      <View style={cardStyle}>
        {header}
        {/* The podium even when empty: three seats to take, then the invitation (Stitch 5). */}
        {!compact ? (
          <>
            <AnimatedPodium items={[]} playKey={`${scope}-${period}-empty`} t={t} />
            <SparseBoard filled={0} me={meRow} onPlay={onPlay} playKey={`${scope}-${period}-empty`} t={t} />
          </>
        ) : (
          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
            {period === 'all'
              ? t('Aucune entrée pour le moment.', 'Poko gen antre.')
              : t('Aucune entrée cette semaine', 'Poko gen antre semèn sa a')}
          </Text>
        )}
        {joinFooter}
        </View>
    );
  }

  // École: a search field over every school, then the top ten and, when yours
  // is further down, your school between its two neighbours.
  const renderSchoolBoard = () => {
    const searching = !partial && query.trim().length > 0;
    const school = mySchool || (myEntry as any)?.school;
    const { top, around, gap } = topWithNeighbours(race, school);
    const found = searching ? searchSchools(race, query) : [];
    const mineKey = normalizeName(school);
    const source = partial ? aggregateBy(entries, 'school', 50) : serverGroups;
    const byKey = new Map(source.map((g) => [g.key, g]));
    const note = (s: RaceStanding) => (partial ? undefined : playersShort(s, t));
    const row = (s: RaceStanding) => (
      <GroupRow
        key={s.key}
        group={byKey.get(s.key)!}
        school={{ place: s.place, score: s.teamXp, note: note(s) }}
        isMine={s.key === mineKey}
        open={expandedKey === s.key}
        onToggle={() => setExpandedKey(expandedKey === s.key ? null : s.key)}
        myUid={myUid}
        field="school"
      />
    );
    return (
      <>
        {!partial ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginBottom: 16, paddingLeft: 12, borderRadius: CORNER, backgroundColor: colors.surface }}>
            <Icon as={Search} size="sm" color={colors.muted} />
            <TextInput
              testID="school-search"
              value={query}
              onChangeText={setQuery}
              placeholder={t('Chercher une école', 'Chèche yon lekòl')}
              placeholderTextColor={colors.muted}
              accessibilityLabel={t('Chercher une école', 'Chèche yon lekòl')}
              autoCorrect={false}
              returnKeyType="search"
              style={{ flex: 1, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 15, color: colors.ink }}
            />
            {query ? (
              <TouchableOpacity testID="school-search-clear" onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('Effacer', 'Efase')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon as={X} size="sm" color={colors.muted} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {searching ? (
          found.length ? found.map(row) : (
            <Text style={{ paddingVertical: 16, textAlign: 'center', fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>
              {t('Aucune école trouvée', 'Nou pa jwenn lekòl la')}
            </Text>
          )
        ) : (
          <>
            <AnimatedPodium
              playKey={`${scope}-${period}`}
              t={t}
              items={top.slice(0, 3).map((s, i) => ({
                key: s.key, rank: (i + 1) as 1 | 2 | 3, name: displaySchoolName(s.label), xp: s.teamXp,
                note: note(s), isMe: s.key === mineKey,
                face: <SchoolCrest name={s.label} size={i === 0 ? 52 : 44} shape="heater" />,
              }))}
            />
            {top.slice(3).map(row)}
            {gap ? (
              <Text testID="school-gap" accessibilityElementsHidden importantForAccessibility="no" style={{ width: G_RANK, textAlign: 'right', fontFamily: fonts.heading, fontSize: 15, color: colors.faint }}>···</Text>
            ) : null}
            {around.map(row)}
          </>
        )}
        {!mySchool && isAuthed ? (
          <TouchableOpacity accessibilityRole="button"
            onPress={() => setShowJoin(true)}
            activeOpacity={0.7}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, alignSelf: 'center', minHeight: 44 }}
          >
            <Icon as={Pencil} size="xs" color={colors.azure} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>
              {t('Ajoute ton école pour y figurer', 'Ajoute lekòl ou pou parèt ladan l')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </>
    );
  };

  return (
    <View style={cardStyle}>
      {header}
      {/* Compact (Home): the period, incl. the last-week fallback, is in Home's section head. */}
      {collectiveField ? (
        groupCount > 0 ? (
          <>
            {isSchool ? renderSchoolBoard() : (
            <>
            <AnimatedPodium
              playKey={`${scope}-${period}`}
              t={t}
              items={groups.slice(0, 3).map((g, i) => ({
                key: g.key, rank: (i + 1) as 1 | 2 | 3,
                name: g.label,
                xp: Number(g.totalXp) || 0, isMe: myGroupKey != null && g.key === myGroupKey,
                face: <InitialDisc label={g.label} size={i === 0 ? 64 : 56} />,
              }))}
            />
            {groups.slice(3).map((g) => (
              <GroupRow
                key={g.key}
                group={g}
                isMine={myGroupKey != null && g.key === myGroupKey}
                open={expandedKey === g.key}
                onToggle={() => setExpandedKey(expandedKey === g.key ? null : g.key)}
                myUid={myUid}
                field={collectiveField}
              />
            ))}
            </>
            )}
            {!myGroupKey && isAuthed && (
              <TouchableOpacity accessibilityRole="button"
                onPress={() => setShowJoin(true)}
                activeOpacity={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, alignSelf: 'center', minHeight: 44 }}
              >
                <Icon as={Pencil} size="xs" color={colors.azure} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>
                  {scope === 'city'
                    ? t('Ajoute ta ville pour y figurer', 'Ajoute vil ou pou parèt ladan l')
                    : t('Ajoute ton département pour y figurer', 'Ajoute depatman ou pou parèt ladan l')}
                </Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          collLoading ? (
            <View style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, textAlign: 'center' }}>{t('Chargement…', 'Ap chaje…')}</Text>
            </View>
          ) : (
            // No group yet: the same three seats to take (premium even when empty).
            <>
              <AnimatedPodium items={[]} playKey={`${scope}-${period}-empty`} t={t} />
              <SparseBoard filled={0} me={null} onPlay={onPlay} playKey={`${scope}-${period}-empty`} t={t} />
            </>
          )
        )
      ) : (
        <>
          {/* Full board leads with a top-3 podium; the compact widget stays a
              plain list. Falls back to a plain list when fewer than 3 ranked. */}
          {/* Boards: one sheet of ranked rows (the website's board), no podium. */}
          {!compact ? (
            <AnimatedPodium
              playKey={`${scope}-${period}`}
              t={t}
              items={displayList.slice(0, 3).map((e: any, i: number) => ({
                key: e.id || String(i), rank: (i + 1) as 1 | 2 | 3, name: e.displayName || t('Élève', 'Elèv'), xp: Number(e.xp) || 0,
                isMe: e.id === myUid, face: <BoardAvatar entry={e} size={i === 0 ? 64 : 56} />,
              }))}
            />
          ) : null}
          <View>
            <Stagger initialDelay={60} step={40}>
              {(!compact ? displayList.slice(3) : displayList).map((entry: any) => (
                <EntryRow key={entry.id} entry={entry} isMe={entry.id === myUid} compact={compact} delta={deltas[entry.id] || 0} />
              ))}
            </Stagger>
          </View>
          {!compact && displayList.length <= 3 ? (
            // A podium with free seats: the invitation, your row, rows 4–6 to come.
            <SparseBoard
              filled={displayList.length}
              me={meRow && !displayList.slice(0, 3).some((e: any) => e.id === myUid) ? meRow : null}
              onPlay={onPlay}
              playKey={`${scope}-${period}`}
              t={t}
            />
          ) : myEntry && !displayList.find((e: any) => e.id === myUid) && (
            <View style={{ marginTop: 8 }}>
              <EntryRow entry={myEntry} isMe compact={compact} delta={deltas[(myEntry as any).id] || 0} />
            </View>
          )}
        </>
      )}
      {/* Few rows: a quiet invitation instead of dead space. */}
      {!compact && !query.trim() && (collectiveField ? groupCount > 0 && groupCount < 6 : displayList.length > 3 && displayList.length < 6) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingVertical: 12 }}>
          <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
            {scope === 'school'
              ? t('Invite ta classe pour faire monter ton école.', 'Envite klas ou pou fè lekòl ou monte.')
              : t('Invite tes amis à jouer avec toi.', 'Envite zanmi ou vin jwe avè w.')}
          </Text>
          <TouchableOpacity
            onPress={() => {
              tapLight();
              logInviteSent('other');
              void Share.share({ message: t('Viens jouer avec moi sur EdLight Academy : https://academy.edlight.org', 'Vin jwe avè m sou EdLight Academy : https://academy.edlight.org') });
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Inviter', 'Envite')}
            hitSlop={8}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure }}>{t('Inviter', 'Envite')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {joinFooter}
      {/* R6 (Ted: "all types of classement"): the category boards, under the main board. */}
      {!compact ? <BoardCategories /> : null}
    </View>
  );
}

/**
 * The student's own row, pinned above the tab bar on the full board when their
 * rank is below the first screen (podium + a few rows). Compact tonal row,
 * radius 14, no pill. Guests and unranked students get nothing.
 */
export function MyRankRow({ bottom, pageSize = 25, period = 'week' }: { bottom: number; pageSize?: number; period?: BoardPeriod }) {
  const { colors } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { myEntry, myRank } = useLeaderboard(pageSize, period);
  if (!myEntry || !myRank || myRank <= 6) return null;
  const name = (myEntry as any).displayName || t('Élève', 'Elèv');
  return (
    <View
      accessible
      accessibilityLabel={`${t('Ton rang', 'Ran ou')} ${myRank}, ${name}, ${(myEntry as any).xp ?? 0} XP`}
      style={{ position: 'absolute', left: 20, right: 20, bottom, flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingRight: 12, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: colors.surface }}
    >
      <View style={{ width: G_RANK, marginRight: G_GAP, alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure, fontVariant: ['tabular-nums'] }}>{myRank}</Text>
      </View>
      <View style={{ width: G_FACE, marginRight: G_GAP, alignItems: 'center' }}><BoardAvatar entry={myEntry} size={32} /></View>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.2, color: colors.azure }}>{name}{t(' (toi)', ' (ou)')}</Text>
      <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>
        {nf((myEntry as any).xp)}<Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}> XP</Text>
      </Text>
    </View>
  );
}
