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
import { Share2, UserPlus } from 'lucide-react-native';
import { IconGrid, IconTile, IconRail, RAIL_TILE_W } from './IconGrid';
import { GAMES } from '../../data/games';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from '../../data/triviaData';
import { weeklyGameId, WEEKLY_GAME_XP_MULTIPLIER } from '../../utils/weeklyGame';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useLeaderboard } from '../../hooks/useLeaderboard';
import DuelResults from './DuelResults';
import SchoolRace from '../trivia/SchoolRace';
import Leaderboard, { MyRankRow, type BoardScope, type BoardPeriod } from '../Leaderboard';
import PressableScale from '../ui/PressableScale';
import { tapLight } from '../../utils/haptics';
import InviteSheet from '../InviteSheet';
import { shareScore } from '../../services/scoreShare';
import ArenaCompetitions, { BAND } from '../arena/ArenaCompetitions';
import { AvatarButton } from '../ui/ScreenHeader';
import { setStatusBarStyle } from 'expo-status-bar';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts, useColorScheme, useTheme, CORNER } from '../../theme/theme';
import { PackSectionTitle } from '../pack/PackKit';
import ArenaPlaySections from '../arena/ArenaPlaySections';
import { groupDigits } from './night';
import { ValueRow } from '../bd';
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

/* Défi du jour: the Arène's navy/gold focal card now (ArenaPlaySections, R2).
   Re-exported for Home's Arène row. */
export { DAILY_ROUND, DAILY_XP, untilMidnight } from '../arena/ArenaPlaySections';

/** Quiz à thème, grouped into shelves (R3: horizontal rails; the games grid shows ≤ SHELF_MAX). */
const THEME_SHELVES: { key: string; fr: string; ht: string; ids: string[] }[] = [
  { key: 'matieres', fr: 'Matières', ht: 'Matyè', ids: ['maths_eclair', 'chimie_symboles', 'bio_corps', 'sciences', 'anglais_vocab'] },
  { key: 'haiti', fr: 'Haïti', ht: 'Ayiti', ids: ['histoire_haiti', 'geo_haiti', 'culture_haiti', 'personnalites_haiti', 'proverbes_haiti', 'symboles_haiti', 'sport_haiti'] },
  { key: 'monde', fr: 'Le monde', ht: 'Lemonn', ids: ['capitals', 'currencies', 'flags'] },
];
const SHELF_MAX = 6;

/** The hub's segments (design pack 05-arene): one flat track, the chosen
 *  option on the page colour, ink bold; the others muted. One 10pt corner. */
function HubSegments({ options, value, onChange, navy = false }: { options: { key: HubTab; label: string }[]; value: HubTab; onChange: (k: HubTab) => void; navy?: boolean }) {
  const { colors, isDark } = useTheme();
  // On the Compétitions navy band: a FILLED darker well (item 3: no outline, no
  // translucent fill under a line), the chosen option white with navy ink.
  const track = navy ? BAND.track2 : colors.surface;
  const onBg = navy ? '#FFFFFF' : isDark ? colors.surfaceAlt : colors.bg;
  const onInk = navy ? BAND.navy : colors.ink;
  const offInk = navy ? 'rgba(255,255,255,0.72)' : colors.muted;
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, marginHorizontal: 20, padding: 4, borderRadius: CORNER, backgroundColor: track }}>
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
            style={{ flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER - 2, backgroundColor: on ? onBg : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 13, lineHeight: 18, color: on ? onInk : offInk }}>{o.label}</Text>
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
  // Header XP (R3): the profile total, else this week's board XP (the same
  // shared query the sections below read); nothing when neither is known.
  const { myEntry } = useLeaderboard(25, 'week');
  const totalXp = Number(level.xp) || 0;
  const weekXp = Number((myEntry as any)?.xp) || 0;
  const headerXp = !isAuthed ? null : totalXp > 0 ? `${groupDigits(totalXp)} XP` : weekXp > 0 ? t(`${groupDigits(weekXp)} XP cette semaine`, `${groupDigits(weekXp)} XP semèn sa a`) : null;

  const navigation = useNavigation<any>();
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
  const scheme = useColorScheme(); // re-render on a theme switch (arenaBoard reads it live)
  // R7: ONE Arène header on all three segments, the navy band (title + segments
  // only, pinned, ≤ 150pt); it runs under the status bar, so light content.
  const navy = true;
  useFocusEffect(
    React.useCallback(() => {
      // After the host screen's own focus effect (it runs later, as the parent).
      const id = setTimeout(() => setStatusBarStyle(navy || scheme === 'dark' ? 'light' : 'dark', true), 0);
      return () => { clearTimeout(id); setStatusBarStyle(scheme === 'dark' ? 'light' : 'dark', true); };
    }, [navy, scheme]),
  );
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
  const scrollPad = { paddingHorizontal: tab === 'jouer' ? 20 : SIDE, paddingTop: 8, paddingBottom: tab === 'jouer' ? barSpace : tab === 'classement' ? barSpace + 72 : barSpace };
  // The cover grid: three square tiles per row, sized from the measured width.
  const [boardView, setBoardView] = useState<{ scope: BoardScope; period: BoardPeriod }>({ scope: 'national', period: 'week' });
  useEffect(() => { setBoardView((v) => ({ ...v, scope: boardScope })); }, [boardScope]);

  // TF Dec 30 ("all this can be scrolled away"): title, XP and segments are the
  // first thing in each segment's scroll view, not a pinned bar.
  const band = (
      <View testID="arena-band" style={{ backgroundColor: BAND.navy }}>
        {/* Pull-down bounce stays navy. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: BAND.navy }} />
        <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 }}>
            <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flex: 1, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: '#FFFFFF' }}>{t('Arène', 'Arèn')}</Text>
            <AvatarButton />
          </View>
          {headerXp ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: BAND.soft }}>{headerXp}</Text> : null}
        </View>
        <HubSegments options={segs} value={tab} onChange={changeTab} navy />
        <View testID="jeux-tabs-rule" style={{ height: 12 }} />
      </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Header (design pack): the title, the student's XP (real data only, R4:
          no filler subtitle), the avatar. */}
      {/* The navy under the status bar stays put; the band itself scrolls with each segment. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -insets.top - 4, height: insets.top + 4, backgroundColor: BAND.navy, zIndex: 2 }} />

      {/* ── Arène — the hub ── */}
      {tab === 'arene' && (
        // Stitch "navy band" + season track (Ted 2026-12-29); owns its scroll view.
        <ArenaCompetitions
          header={band}
          onPractice={() => onStartTrivia('practice')}
          onDuel={() => onStartTrivia('challenge')}
          onMiniGames={() => changeTab('jouer')}
          onOpenBoard={(scope) => { setBoardScope(scope); changeTab('classement'); }}
          onDaily={onStartDaily}
          onScroll={onScroll}
          paddingBottom={barSpace + 24}
        />
      )}

      {/* ── Jeux ── */}
      {tab === 'jouer' && (
        <ScrollView contentContainerStyle={[scrollPad, { paddingTop: 0 }]} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
          <View style={{ marginHorizontal: -scrollPad.paddingHorizontal, marginBottom: 8 }}>{band}</View>
          {/* Design pack top half: À la une, the four défis, the school, the podium, Prochainement. */}
          <ArenaPlaySections
            onStartTrivia={onStartTrivia}
            onCompetitions={() => changeTab('arene')}
            onBoard={(scope) => { setBoardScope(scope); changeTab('classement'); }}
            daily={daily ?? null}
            onStartDaily={onStartDaily}
          />

          {/* What came back from the duels you sent — nothing until an
              opponent has actually played one. */}
          <DuelResults isCreole={isCreole} onRematch={onRematch} />

          {/* Below the pack's sections: the games, then the themes as left-aligned
              shelves (R2 / Ted: ≤ 6 per shelf, "Tout voir" for the rest). */}
          <PackSectionTitle title={t('Jeux', 'Jwèt')} />
          <IconGrid testID="games-grid" compact style={{ marginTop: 4 }}>
            {GAMES.slice(0, SHELF_MAX).map((g) => {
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
                  align="center"
                  a11y={[name, record != null ? (isCreole ? `rekò ${record}` : `record ${record}`) : `${g.minutes} min`, weekly ? (isCreole ? `Jwèt semèn nan, XP ×${WEEKLY_GAME_XP_MULTIPLIER}` : `Jeu de la semaine, XP ×${WEEKLY_GAME_XP_MULTIPLIER}`) : null].filter(Boolean).join('. ')}
                  onPress={() => open(g.id)}
                />
              );
            })}
          </IconGrid>

          {/* Every trivia theme is a game of its own (Ted: "we have way more games than is shown").
              R3: each shelf is a horizontal rail (64pt tiles, 12pt apart), so the
              screen stays short and every theme is one swipe away. */}
          {THEME_SHELVES.map((shelf) => {
            const cats = shelf.ids.map((id) => (TRIVIA_CATEGORIES as any[]).find((c) => c.id === id)).filter(Boolean);
            if (!cats.length) return null;
            return (
              <View key={shelf.key} testID={`themes-${shelf.key}`}>
                <PackSectionTitle title={t(shelf.fr, shelf.ht)} />
                <IconRail testID={`themes-rail-${shelf.key}`} style={{ marginTop: 4 }}>
                  {cats.map((c: any) => {
                    const name = isCreole ? (c.nameHt ?? c.name) : c.name;
                    const best = Number(byCategory[c.id]?.bestPct) || 0;
                    const count = (TRIVIA_QUESTIONS as Record<string, unknown[]>)[c.id]?.length ?? 0;
                    // Owner: no question count under the icon; a record shows once there is one.
                    const line = best > 0 ? `${isCreole ? 'Rekò' : 'Record'} ${best} %` : undefined;
                    const spoken = best > 0 ? line : t(`${count} questions`, `${count} kesyon`);
                    return (
                      <IconTile
                        key={c.id}
                        tid={`theme-tile-${c.id}`}
                        art={c.id}
                        name={name}
                        line={line}
                        align="center"
                        width={RAIL_TILE_W}
                        a11y={`${name}. ${spoken}`}
                        onPress={() => (onStartTheme ? onStartTheme(c.id) : onStartTrivia('practice'))}
                      />
                    );
                  })}
                </IconRail>
              </View>
            );
          })}

          {/* The four défis sit at the top (ArenaPlaySections); Tournoi privé is in Compétitions. */}
          {/* Round 7: one place per feature. What stays here: invite and share (signed in). */}
          {isAuthed ? (
            <>
              <PackSectionTitle title={t('Avec tes amis', 'Ak zanmi ou')} />
              <ValueRow
                icon={UserPlus}
                title={t('Inviter des amis', 'Envite zanmi')}
                onPress={() => setInviteOpen(true)}
                accessibilityLabel={t('Inviter des amis', 'Envite zanmi')}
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
          <ScrollView contentContainerStyle={[scrollPad, { paddingHorizontal: 20, paddingTop: 0 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
            <View style={{ marginHorizontal: -20, marginBottom: 8 }}>{band}</View>
            {/* r8: the board's scope row carries its own 8pt top gap (second-level switch). */}
            <View style={{ gap: 24 }}>
              <SchoolRace isCreole={isCreole} />
              {/* r11: no "Tout le classement" link here — this tab IS the leaderboard. */}
              <Leaderboard key={boardScope} compact={false} maxRows={25} tone="night" onViewChange={setBoardView} initialScope={boardScope} onPlay={() => navigation.navigate('ArenaQuick')} />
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
