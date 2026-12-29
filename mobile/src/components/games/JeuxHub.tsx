/**
 * Direction A (2026-12-28, Ted's TestFlight note: "can the games be more
 * polished, visually appealing", next to the Code app's games grid): the Jeux
 * segment opens on the Défi du jour as the screen's one tonal hero block (10
 * segments, XP, time left today), then the six games as illustrated cover
 * tiles (gameArt.tsx) with the name and the record under each, then the 15
 * trivia themes and the Arène's défis in the same grid. No Records tab any more:
 * the record holders live in Classement › Par jeu. No account bar on the Arène.
 *
 * Boards (2026-12-27): the tab now speaks the website's light system (the
 * redesigned /arena and /jeux). A page title, underlined tabs (Arène first,
 * like the website's "Arène" tab), white pages, hairline rows, one ink-blue
 * primary per segment. The Arène segment is the hub (ArenaArcade): the night
 * city as one contained band, "Jouer une partie", "Trois façons de gagner".
 *
 * Before Boards:
 * JeuxHub — the games tab landing, "Ligue + Console" (chosen Aug 2026) on the
 * Arène's night (Stitch 08 / 08b, DIRECTION §8). One world for the whole tab:
 * Jouer, Arène, Records and Classement all sit on #050B1A with opaque tonal
 * cards, so switching segments never switches palettes.
 *
 *  - Header: page title + two opaque total chips (XP, série) — white, not
 *    gold: they are totals, not something just earned.
 *  - Segmented tone="night".
 *  - Jouer: Défi du jour feature card (the screen's one coral), the six games
 *    as 64px round console buttons in 3 columns (Ted's chosen shape; the
 *    rainbow fills are gone — every button is the same night tone), then the
 *    duel / invite / rank rows.
 *  - Arène: ArenaArcade — the night city, lobby, cabinets and podium (real
 *    schools, real ranks, real events only; the native port of web /arena).
 *  - Records: community best per game + your own best.
 *  - Classement: the school race + the shared board in tone="night".
 */

import React, { useEffect, useState } from 'react';
import type { TriviaIntent } from '../../utils/triviaIntent';
import { View, Text, ScrollView } from 'react-native';
import { Share2, Timer, UserPlus, ChevronRight } from 'lucide-react-native';
import { GameArt } from './gameArt';
import { IconGrid, IconTile } from './IconGrid';
import { GAMES } from '../../data/games';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from '../../data/triviaData';
import { weeklyGameId, WEEKLY_GAME_XP_MULTIPLIER } from '../../utils/weeklyGame';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import DuelResults from './DuelResults';
import SchoolRace from '../trivia/SchoolRace';
import Leaderboard, { MyRankRow, type BoardScope, type BoardPeriod } from '../Leaderboard';
import PressableScale from '../ui/PressableScale';
import { tapLight } from '../../utils/haptics';
import InviteSheet from '../InviteSheet';
import { shareScore } from '../../services/scoreShare';
import ArenaArcade from '../arena/ArenaArcade';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts, useColorScheme, useTheme, CORNER } from '../../theme/theme';
import { PackHeader } from '../pack/PackKit';
import ArenaPlaySections from '../arena/ArenaPlaySections';
import { groupDigits } from './night';
import { HeroBlock, StatNumber, Label, SectionTitle, ValueRow, metaLine, quietGrey } from '../bd';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../../navigation/tabBarSpace';
import Icon from '../ui/Icon';

const SIDE = 16;
type HubTab = 'jouer' | 'arene' | 'classement';

interface JeuxHubProps {
  onSelectGame: (id: string) => void;
  /** Open Trivia for practice, or for a friend challenge (the duel path). */
  onStartTrivia: (intent?: TriviaIntent) => void;
  onStartDaily: () => void;
  /** Replay a duel's category — the rematch, straight from the result. */
  onRematch: (categoryId: string) => void;
  /** Open one trivia theme in practice (the "Quiz à thème" tiles). */
  onStartTheme?: (categoryId: string) => void;
  /** A segment asked for from outside (Home's Explorer; the old Records → Classement › Par jeu). */
  request?: { tab: HubTab; scope?: 'game'; nonce: number } | null;
}

/* ─── Défi du jour: the screen's one tonal hero block, 10 segments ─── */
const DAILY_ROUND = 10;
const DAILY_XP = 50;

/** "6 h 12" until local midnight (the daily round resets on the local date, streakService.todayStr). */
export function untilMidnight(now: Date): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function DailyHero({
  daily, isCreole, onStart,
}: { daily: { completedToday?: boolean; score?: number | null; total?: number | null; xpEarned?: number } | null; isCreole: boolean; onStart: () => void }) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors, isDark } = useTheme();
  const now = useMinuteClock();
  const done = !!daily?.completedToday;
  const total = done ? Math.max(1, Number(daily?.total) || DAILY_ROUND) : DAILY_ROUND;
  const score = done ? Math.max(0, Math.min(total, Number(daily?.score) || 0)) : 0;
  const xp = done ? Number(daily?.xpEarned) || 0 : DAILY_XP;
  const left = untilMidnight(now);
  const a11y = done
    ? t(`Défi du jour terminé : ${score} sur ${total}. Nouveau défi dans ${left}.`, `Defi jodi a fini : ${score} sou ${total}. Nouvo defi nan ${left}.`)
    : t(`Défi du jour. ${DAILY_ROUND} questions, plus ${DAILY_XP} XP. Encore ${left}.`, `Defi jodi a. ${DAILY_ROUND} kesyon, plis ${DAILY_XP} XP. Rete ${left}.`);
  // Compact (Ted 2026-12-28: "no cards that are too big"): one row — the
  // daily cover, title + count/time, XP — then
  // the 10 segments.
  return (
    <HeroBlock onPress={done ? undefined : onStart} accessibilityLabel={a11y} style={{ marginTop: 4, paddingVertical: 14 }}>
      <View testID="daily-hero" accessible={done} accessibilityLabel={done ? a11y : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {/* Flat cover, no sticker: the title already says "Défi du jour". */}
          <GameArt gameId="daily" size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink }}>
              {done ? t('Défi du jour terminé', 'Defi jodi a fini') : t('Défi du jour', 'Defi jodi a')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
              <Label size={15} style={{ fontVariant: ['tabular-nums'] }}>{`${score}/${total}`}</Label>
              <Text style={{ color: C.muted, opacity: 0.45, fontSize: 15 }}>/</Text>
              <Icon as={Timer} color={C.muted} size="xs" />
              <Label size={15} style={{ fontVariant: ['tabular-nums'] }}>{left}</Label>
            </View>
          </View>
          {xp > 0 ? (
            <View style={{ alignItems: 'flex-end' }}>
              <StatNumber value={`+${xp}`} size={20} color={done ? C.gold : C.signal} />
              <Label>XP</Label>
            </View>
          ) : null}
          {/* The card is the start (no floating bar on the Arène, design pack). */}
          {!done ? <Icon as={ChevronRight} color={quietGrey(isDark)} size="md" style={{ marginLeft: -4 }} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 14 }}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < score ? C.signal : colors.border }} />
          ))}
        </View>
      </View>
    </HeroBlock>
  );
}



/** The hub's segments (design pack 05-arene): one flat track, the chosen
 *  option on the page colour, ink bold; the others muted. One 10pt corner. */
function HubSegments({ options, value, onChange }: { options: { key: HubTab; label: string }[]; value: HubTab; onChange: (k: HubTab) => void }) {
  const { colors, isDark } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, marginHorizontal: 20, padding: 4, borderRadius: CORNER, backgroundColor: colors.surface }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <PressableScale
            key={o.key}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            pressedScale={1}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={{ flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER, backgroundColor: on ? (isDark ? colors.surfaceAlt : colors.bg) : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 13, lineHeight: 18, color: on ? colors.ink : colors.muted }}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ─── Hub ─── */
export default function JeuxHub({ onSelectGame, onStartTrivia, onStartDaily, onRematch, onStartTheme, request }: JeuxHubProps) {
  const { profile, level, isAuthed, daily } = useTrivia();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [tab, setTab] = useState<HubTab>('jouer');
  // Whether the open segment's content has scrolled under the sticky tabs (r11).
  const [scrolled, setScrolled] = useState(false);
  const changeTab = (k: HubTab) => { setScrolled(false); setTab(k); };
  const [boardScope, setBoardScope] = useState<'national' | 'school' | 'game'>('national');
  useEffect(() => {
    if (!request) return;
    setScrolled(false);
    setTab(request.tab);
    setBoardScope(request.scope === 'game' ? 'game' : 'national');
  }, [request]);
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const past = e.nativeEvent.contentOffset.y > 0;
    if (past !== scrolled) setScrolled(past);
  };
  useColorScheme(); // re-render on a theme switch (arenaBoard reads it live)
  // Invite/referral sheet — the SAME component ProfileScreen opens.
  const [inviteOpen, setInviteOpen] = useState(false);

  const highScores: Record<string, number> = profile?.games?.highScores || {};
  const byCategory: Record<string, { bestPct?: number }> = (profile as any)?.byCategory || {};

  // Best personal record across the games — the one number worth bragging
  // about. Null for a brand-new player (never share a 0).
  const bestPersonal = (() => {
    let bestId: string | null = null;
    let bestScore = 0;
    for (const g of GAMES) {
      const s = highScores[g.id];
      if (typeof s === 'number' && s > bestScore) { bestScore = s; bestId = g.id; }
    }
    const game = bestId ? GAMES.find((g) => g.id === bestId) : null;
    return game ? { game, score: bestScore } : null;
  })();

  // Jeu de la semaine — rotates on the leaderboard's ISO week (Monday reset).
  const featuredId = weeklyGameId();
  const open = (id: string) => (id === 'trivia' ? onStartTrivia('practice') : onSelectGame(id));

  // Design pack (05-arene): Jouer (défis, school, podium, then the games),
  // Compétitions (the arcade: championship, tournois, Mode Histoire...),
  // Classements. The keys stay for Home's hub requests.
  const segs: { key: HubTab; label: string }[] = [
    { key: 'jouer', label: t('Jouer', 'Jwe') },
    { key: 'arene', label: t('Compétitions', 'Konpetisyon') },
    { key: 'classement', label: t('Classements', 'Klasman') },
  ];

  // 16pt under the sticky tabs; the bottom clears the tab bar (no floating action bar).
  const insets = useSafeAreaInsets();
  const barSpace = tabBarSpace(insets.bottom) + 16;
  const scrollPad = { paddingHorizontal: tab === 'jouer' ? 20 : SIDE, paddingTop: 0, paddingBottom: tab === 'jouer' ? barSpace : tab === 'classement' ? barSpace + 72 : barSpace };
  // The cover grid: three square tiles per row, sized from the measured width.
  const [boardView, setBoardView] = useState<{ scope: BoardScope; period: BoardPeriod }>({ scope: 'national', period: 'week' });
  useEffect(() => { setBoardView((v) => ({ ...v, scope: boardScope })); }, [boardScope]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Header (design pack): the title, "À toi de jouer / 1 250 XP", the avatar. */}
      <PackHeader
        title={t('Arène', 'Arèn')}
        subtitle={isAuthed
          ? metaLine(t('À toi de jouer', 'Se tou pa w'), `${groupDigits(level.xp)} XP`)
          : t('À toi de jouer', 'Se tou pa w')}
        style={{ paddingBottom: 14 }}
      />

      {/* r11 sticky tabs: an opaque white band; the full-width hairline shows only
          while content sits under it (scrolled), and a fixed 12pt white inset under
          the rule keeps scrolled content from ever touching it (the scroll views
          start below the band, so nothing half-cut shows above). */}
      <View style={{ backgroundColor: C.bg, zIndex: 2 }}>
        <HubSegments options={segs} value={tab} onChange={changeTab} />
        <View testID="jeux-tabs-rule" style={{ height: 1, backgroundColor: scrolled ? C.hairline : 'transparent' }} />
        <View style={{ height: 12 }} />
      </View>

      {/* ── Arène — the hub ── */}
      {tab === 'arene' && (
        // The arcade owns its scroll view and pins its primary at the bottom (round 6, r11).
        <ArenaArcade
          onPractice={() => onStartTrivia('practice')}
          onDuel={() => onStartTrivia('challenge')}
          onMiniGames={() => changeTab('jouer')}
          onOpenBoard={(scope) => { setBoardScope(scope); changeTab('classement'); }}
          onScroll={onScroll}
        />
      )}

      {/* ── Jeux ── */}
      {tab === 'jouer' && (
        <ScrollView contentContainerStyle={scrollPad} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
          {/* Design pack top half: À la une, the four défis, the school, the podium, Prochainement. */}
          <ArenaPlaySections
            onStartTrivia={onStartTrivia}
            onCompetitions={() => changeTab('arene')}
            onBoard={(scope) => { setBoardScope(scope); changeTab('classement'); }}
          />

          {/* What came back from the duels you sent — nothing until an
              opponent has actually played one. */}
          <View style={{ height: 28 }} />
          <DuelResults isCreole={isCreole} onRematch={onRematch} />

          {/* Direction A: the Défi du jour is the one tonal hero block, then the
              games as illustrated cover tiles (Ted, TestFlight 2026-12-28). */}
          <DailyHero daily={daily} isCreole={isCreole} onStart={onStartDaily} />

          <SectionTitle title={t('Jeux', 'Jwèt')} />
          <IconGrid testID="games-grid">
            {GAMES.map((g) => {
              const name = isCreole ? g.nameHt : g.name;
              const weekly = g.id === featuredId;
              const record = highScores[g.id];
              const line = weekly
                ? `XP ×${WEEKLY_GAME_XP_MULTIPLIER}`
                : record != null ? `${isCreole ? 'Rekò' : 'Record'} ${groupDigits(record)}` : `${g.minutes} min`;
              return (
                <IconTile
                  key={g.id}
                  tid={`game-tile-${g.id}`}
                  art={g.id}
                  name={name}
                  line={line}
                  lineTone={weekly ? 'accent' : 'muted'}
                  a11y={[name, record != null ? (isCreole ? `rekò ${record}` : `record ${record}`) : `${g.minutes} min`, weekly ? (isCreole ? `Jwèt semèn nan, XP ×${WEEKLY_GAME_XP_MULTIPLIER}` : `Jeu de la semaine, XP ×${WEEKLY_GAME_XP_MULTIPLIER}`) : null].filter(Boolean).join('. ')}
                  onPress={() => open(g.id)}
                />
              );
            })}
          </IconGrid>

          {/* Every trivia theme is a game of its own (Ted: "we have way more games than is shown"). */}
          <SectionTitle title={t('Quiz à thème', 'Quiz pa tèm')} style={{ marginTop: 32 }} />
          <IconGrid testID="themes-grid">
            {(TRIVIA_CATEGORIES as any[]).map((c) => {
              const name = isCreole ? (c.nameHt ?? c.name) : c.name;
              const best = Number(byCategory[c.id]?.bestPct) || 0;
              const count = (TRIVIA_QUESTIONS as Record<string, unknown[]>)[c.id]?.length ?? 0;
              const line = best > 0 ? `${isCreole ? 'Rekò' : 'Record'} ${best} %` : t(`${count} questions`, `${count} kesyon`);
              return (
                <IconTile
                  key={c.id}
                  tid={`theme-tile-${c.id}`}
                  art={c.id}
                  name={name}
                  line={line}
                  a11y={`${name}. ${line}`}
                  onPress={() => (onStartTheme ? onStartTheme(c.id) : onStartTrivia('practice'))}
                />
              );
            })}
          </IconGrid>

          {/* The four défis sit at the top (ArenaPlaySections); Tournoi privé is in Compétitions. */}
          {/* Round 7: one place per feature. What stays here: invite and share (signed in). */}
          {isAuthed ? (
            <>
              <SectionTitle title={t('Avec tes amis', 'Ak zanmi ou')} style={{ marginTop: 32 }} />
              <ValueRow
                icon={UserPlus}
                title={t('Inviter des amis', 'Envite zanmi')}
                subtitle={t('+1 gel de série chacun', '+1 jèl seri chak')}
                onPress={() => setInviteOpen(true)}
                accessibilityLabel={t('Inviter des amis. +1 gel de série chacun', 'Envite zanmi. +1 jèl seri chak')}
                last={!bestPersonal}
              />
              {bestPersonal ? (
                <ValueRow
                  icon={Share2}
                  title={t('Partager mon meilleur score', 'Pataje pi bon nòt mwen')}
                  subtitle={isCreole ? bestPersonal.game.nameHt : bestPersonal.game.name}
                  value={groupDigits(bestPersonal.score)}
                  last
                  onPress={() => {
                    void shareScore({
                      title: isCreole ? bestPersonal.game.nameHt : bestPersonal.game.name,
                      score: bestPersonal.score,
                      lang: isCreole ? 'ht' : 'fr',
                    });
                  }}
                  accessibilityLabel={t(`Partager mon meilleur score, ${bestPersonal.score}`, `Pataje pi bon nòt mwen, ${bestPersonal.score}`)}
                />
              ) : null}
            </>
          ) : null}
        </ScrollView>
      )}

      {/* ── Classement — the race, then the shared board, embedded ── */}
      {tab === 'classement' && (
        <>
          <ScrollView contentContainerStyle={[scrollPad, { paddingHorizontal: 20 }]} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
            {/* r8: the board's scope row carries its own 8pt top gap (second-level switch). */}
            <View style={{ gap: 24 }}>
              <SchoolRace isCreole={isCreole} />
              {/* r11: no "Tout le classement" link here — this tab IS the leaderboard. */}
              <Leaderboard key={boardScope} compact={false} maxRows={25} tone="night" onViewChange={setBoardView} initialScope={boardScope} />
            </View>
          </ScrollView>
          {/* Your own row, pinned above the tab bar when you are below the first screen. */}
          {boardView.scope === 'national' ? <MyRankRow bottom={tabBarSpace(insets.bottom) + 8} pageSize={25} period={boardView.period} /> : null}
        </>
      )}

      {/* Referral sheet (Modal) — mounted once at the root. */}
      <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} lang={isCreole ? 'ht' : 'fr'} />
    </View>
  );
}
