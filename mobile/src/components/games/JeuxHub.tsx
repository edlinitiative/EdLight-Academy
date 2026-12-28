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
import { Share2, Target, Timer, Play, Swords, UserPlus } from 'lucide-react-native';
import { GameArt } from './gameArt';
import { IconGrid, IconTile } from './IconGrid';
import { GAMES } from '../../data/games';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from '../../data/triviaData';
import { useNavigation } from '@react-navigation/native';
import { DUEL_WIN_XP } from '../../../../shared/arena/rival';
import { weeklyGameId, WEEKLY_GAME_XP_MULTIPLIER } from '../../utils/weeklyGame';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useStreak } from '../../hooks/useStreak';
import DuelResults from './DuelResults';
import SchoolRace from '../trivia/SchoolRace';
import Leaderboard, { MyRankRow, type BoardScope, type BoardPeriod } from '../Leaderboard';
import PressableScale from '../ui/PressableScale';
import { tapLight } from '../../utils/haptics';
import InviteSheet from '../InviteSheet';
import { shareScore } from '../../services/scoreShare';
import ArenaArcade from '../arena/ArenaArcade';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { groupDigits } from './night';
import { LargeTitle, HeroBlock, StatNumber, Label, SectionTitle, ValueRow, ActionBar, actionBarSpace } from '../bd';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../../navigation/tabBarSpace';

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
  // daily icon with its "DU JOUR" corner badge, title + count/time, XP — then
  // the 10 segments.
  return (
    <HeroBlock onPress={done ? undefined : onStart} accessibilityLabel={a11y} style={{ marginTop: 4, paddingVertical: 14 }}>
      <View testID="daily-hero" accessible={done} accessibilityLabel={done ? a11y : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View>
            <GameArt gameId="daily" size={48} />
            <View style={{ position: 'absolute', top: -8, left: -2, width: 52, alignItems: 'center', borderRadius: 4, backgroundColor: '#FFD23F', borderWidth: 1.5, borderColor: '#0F1D33' }}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1} style={{ fontFamily: fonts.heading, fontSize: 9, lineHeight: 12, letterSpacing: 0.4, color: '#0F1D33' }}>{t('DU JOUR', 'JODI A')}</Text>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink }}>
              {done ? t('Défi du jour terminé', 'Defi jodi a fini') : t('Défi du jour', 'Defi jodi a')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
              <Label size={15} style={{ fontVariant: ['tabular-nums'] }}>{`${score}/${total}`}</Label>
              <Text style={{ color: C.muted, opacity: 0.45, fontSize: 15 }}>/</Text>
              <Timer color={C.muted} size={14} strokeWidth={2} />
              <Label size={15} style={{ fontVariant: ['tabular-nums'] }}>{left}</Label>
            </View>
          </View>
          {xp > 0 ? (
            <View style={{ alignItems: 'flex-end' }}>
              <StatNumber value={`+${xp}`} size={20} color={done ? C.gold : C.signal} />
              <Label>XP</Label>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 14 }}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < score ? C.signal : '#D5DEEB' }} />
          ))}
        </View>
      </View>
    </HeroBlock>
  );
}



/** The hub's segments: underlined tabs, as on the website (bd Tabs). r10: first-level switch = 17 bold on / 17 medium muted. */
function HubSegments({ options, value, onChange }: { options: { key: HubTab; label: string }[]; value: HubTab; onChange: (k: HubTab) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 20, marginHorizontal: SIDE }}>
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
            style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? C.signal : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 17, lineHeight: 22, color: on ? C.ink : C.muted }}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ─── Hub ─── */
export default function JeuxHub({ onSelectGame, onStartTrivia, onStartDaily, onRematch, onStartTheme, request }: JeuxHubProps) {
  const navigation = useNavigation<any>();
  const { profile, level, isAuthed, daily } = useTrivia();
  const { streak } = useStreak();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [tab, setTab] = useState<HubTab>('arene');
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
  const freezes: number = streak?.streakFreezes || 0;
  const days = streak?.currentStreak || 0;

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

  const segs: { key: HubTab; label: string }[] = [
    // The Arena's permanent home (audit #11), first — the website's tab is
    // "Arène" and lands on the hub.
    { key: 'arene', label: t('Jouer', 'Jwe') },
    { key: 'jouer', label: t('Jeux', 'Jwèt') },
    { key: 'classement', label: t('Classement', 'Klasman') },
  ];

  // 16pt under the sticky tabs; the bottom clears the floating tab bar (+ the Jeux ActionBar).
  const insets = useSafeAreaInsets();
  const barSpace = tabBarSpace(insets.bottom) + 16;
  const scrollPad = { paddingHorizontal: SIDE, paddingTop: 0, paddingBottom: tab === 'jouer' ? actionBarSpace(insets.bottom) : tab === 'classement' ? barSpace + 72 : barSpace };
  // The cover grid: three square tiles per row, sized from the measured width.
  const [boardView, setBoardView] = useState<{ scope: BoardScope; period: BoardPeriod }>({ scope: 'national', period: 'week' });
  useEffect(() => { setBoardView((v) => ({ ...v, scope: boardScope })); }, [boardScope]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Header: the page title; XP and série as Boards stats. */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingHorizontal: SIDE, paddingTop: 12, paddingBottom: 10 }}>
        <LargeTitle>{t('Arène', 'Arèn')}</LargeTitle>
        {isAuthed ? (
          <View style={{ flexDirection: 'row' }}>
            <HeadStat
              label="XP"
              value={groupDigits(level.xp)}
              accessibilityLabel={t(`${level.xp} XP, niveau ${level.level}`, `${level.xp} XP, nivo ${level.level}`)}
            />
            <HeadStat
              label={freezes > 0 ? t('Série · gel', 'Seri · jèl') : t('Série', 'Seri')}
              value={t(`${days} j`, `${days} j`)}
              divider
              accessibilityLabel={t(`Série de ${days} jours${freezes > 0 ? `, ${freezes} gel` : ''}`, `Seri ${days} jou${freezes > 0 ? `, ${freezes} jèl` : ''}`)}
            />
          </View>
        ) : null}
      </View>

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
          {/* What came back from the duels you sent — nothing until an
              opponent has actually played one. */}
          <DuelResults isCreole={isCreole} onRematch={onRematch} />

          {/* Direction A: the Défi du jour is the one tonal hero block, then the
              games as illustrated cover tiles (Ted, TestFlight 2026-12-28). */}
          <DailyHero daily={daily} isCreole={isCreole} onStart={onStartDaily} />

          <SectionTitle title={t('Jeux', 'Jwèt')} meta={String(GAMES.length)} />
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
          <SectionTitle title={t('Quiz à thème', 'Quiz pa tèm')} meta={String(TRIVIA_CATEGORIES.length)} style={{ marginTop: 32 }} />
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

          {/* The Arène's ways to play, one tap away from here too. */}
          <SectionTitle title={t('Défis', 'Defi')} style={{ marginTop: 32 }} />
          <IconGrid testID="defis-grid">
            {[
              { tid: 'defi-quick', art: 'arena-quick', name: t('Partie rapide', 'Pati rapid'), line: t('10 questions', '10 kesyon'), onPress: () => navigation.navigate('ArenaQuick') },
              { tid: 'defi-duel', art: 'arena-duel', name: t('Défier un ami', 'Defye yon zanmi'), line: `+${DUEL_WIN_XP} XP`, onPress: () => onStartTrivia('challenge') },
              { tid: 'defi-story', art: 'arena-story', name: t('Mode Histoire', 'Mòd Istwa'), line: undefined, onPress: () => navigation.navigate('ArenaStory') },
              { tid: 'defi-room', art: 'arena-room', name: t('Tournoi privé', 'Tounwa prive'), line: undefined, onPress: () => navigation.navigate('Tournois') },
            ].map((d) => (
              <IconTile key={d.tid} tid={d.tid} art={d.art} name={d.name} line={d.line} a11y={[d.name, d.line].filter(Boolean).join('. ')} onPress={d.onPress} />
            ))}
          </IconGrid>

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

      {/* Jeux: the primary in thumb reach (Direction A bottom bar). Guests keep
          playing; the account ask lives on Home and Profil only (Ted, 2026-12-28). */}
      {tab === 'jouer' ? (
        daily?.completedToday ? (
          <ActionBar primary={{ label: t('Défier un ami', 'Defye yon zanmi'), icon: Swords, onPress: () => onStartTrivia('challenge') }} />
        ) : (
          <ActionBar
            secondary={{ label: t('Défier', 'Defye'), icon: Swords, onPress: () => onStartTrivia('challenge'), accessibilityLabel: t('Défier un ami', 'Defye yon zanmi') }}
            primary={{ label: t('Jouer le défi', 'Jwe defi a'), icon: Play, onPress: onStartDaily }}
          />
        )
      ) : null}

      {/* Referral sheet (Modal) — mounted once at the root. */}
      <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} lang={isCreole ? 'ht' : 'fr'} />
    </View>
  );
}

/** A header stat: label above, value below, hairline between (Boards). */
function HeadStat({ label, value, divider = false, accessibilityLabel }: { label: string; value: string; divider?: boolean; accessibilityLabel?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? `${label} ${value}`}
      style={divider ? { marginLeft: 14, paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: C.hairline } : null}
    >
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: C.faint }} maxFontSizeMultiplier={1.3}>{label}</Text>
      <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: C.ink, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.3}>{value}</Text>
    </View>
  );
}
