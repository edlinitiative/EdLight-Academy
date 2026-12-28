/**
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

import React, { useEffect, useState, useRef } from 'react';
import type { TriviaIntent } from '../../utils/triviaIntent';
import { View, Text, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Share2, ChevronRight } from 'lucide-react-native';
import { GAMES } from '../../data/games';
import { getGameRecords } from '../../services/leaderboardService';
import { weeklyGameId, WEEKLY_GAME_XP_MULTIPLIER } from '../../utils/weeklyGame';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useStreak } from '../../hooks/useStreak';
import DailyChallengeBanner from './DailyChallengeBanner';
import DuelResults from './DuelResults';
import SchoolRace from '../trivia/SchoolRace';
import Leaderboard from '../Leaderboard';
import PressableScale from '../ui/PressableScale';
import { tapLight } from '../../utils/haptics';
import ShareCardCapture, { type ShareCardCaptureHandle } from '../share/ShareCardCapture';
import InviteSheet from '../InviteSheet';
import { shareScore } from '../../services/scoreShare';
import ArenaArcade from '../arena/ArenaArcade';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { NightLink, NightRow, groupDigits, nightType } from './night';
import { LargeTitle, SectionHead, SECTION_GAP, BottomAction, BOTTOM_ACTION_HEIGHT_WITH_LINK } from '../bd';
import Button from '../ui/Button';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from '../../navigation/tabBarSpace';

/** One value line per game: what it is in numbers, then its length. */
const GAME_VALUE: Record<string, [string, string]> = {
  // Vrai ou Faux and Calcul éclair: the length alone ("2 min", round 6).
  trivia: ['15 catégories', '15 kategori'],
  memoire: ['Pays et capitales', 'Peyi ak kapital'],
  'mo-kache': ['6 essais', '6 esè'],
  suites: ['10 suites', '10 sekans'],
};

/** Games whose value line already says their length (Mo Kaché: 6 tries, not minutes). */
const NO_MINUTES = new Set(['mo-kache']);

const SIDE = 16;
type HubTab = 'jouer' | 'arene' | 'records' | 'classement';

interface GameRecord {
  score: number;
  displayName: string;
  uid?: string;
}

interface JeuxHubProps {
  onSelectGame: (id: string) => void;
  /** Open Trivia for practice, or for a friend challenge (the duel path). */
  onStartTrivia: (intent?: TriviaIntent) => void;
  onStartDaily: () => void;
  /** Replay a duel's category — the rematch, straight from the result. */
  onRematch: (categoryId: string) => void;
}

/* ─── Records: best-ever score per arcade game + holder ─── */
function GameRecords({
  isCreole, records, loading, highScores,
}: { isCreole: boolean; records: Record<string, GameRecord>; loading: boolean; highScores: Record<string, number> }) {
  const user = useStore((s) => s.user);
  const shareRef = useRef<ShareCardCaptureHandle>(null);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const arcade = GAMES.filter((g) => g.id !== 'trivia');

  return (
    <>
      <ShareCardCapture ref={shareRef} />
      <SectionHead title={t('Records de la communauté', 'Rekò kominote a')} style={{ marginTop: 16 }} />
      <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }} accessibilityLiveRegion={loading ? 'polite' : 'none'}>
        {arcade.map((g) => {
          const rec = records[g.id];
          const mine = highScores[g.id];
          // The signed-in student holds this record → offer to share the N°1 card.
          const isHolder = !!rec?.uid && !!user?.uid && rec.uid === user.uid;
          const name = isCreole ? g.nameHt : g.name;
          return (
            <View
              key={g.id}
              accessible
              accessibilityLabel={[
                name,
                loading ? t('chargement', 'ap chaje') : rec ? t(`record ${rec.score} par ${rec.displayName}`, `rekò ${rec.score} pa ${rec.displayName}`) : t('record à prendre', 'rekò pou pran'),
                mine != null ? t(`ton record ${mine}`, `rekò pa w ${mine}`) : null,
              ].filter(Boolean).join(', ')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.hairline }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={[nightType.cardTitle, { color: C.ink }]}>{name}</Text>
                <Text numberOfLines={1} style={[nightType.meta, { color: C.faint }]}>
                  {loading
                    ? t('Chargement…', 'N ap chaje…')
                    : rec
                      ? t(`par ${rec.displayName}`, `pa ${rec.displayName}`)
                      : t('Personne encore : à prendre', 'Poko gen pèsonn : pou pran')}
                  {mine != null ? t(` · toi ${mine}`, ` · ou ${mine}`) : ''}
                </Text>
              </View>
              {isHolder ? (
                <PressableScale
                  onPress={() => shareRef.current?.share({ mode: 'rank', subject: g.name, scoreLabel: `${rec!.score}`, holder: rec!.displayName })}
                  hitSlop={8}
                  pressedScale={1}
                  accessibilityRole="button"
                  accessibilityLabel={t('Partager mon record', 'Pataje rekò mwen')}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Share2 color={C.signal} size={18} />
                </PressableScale>
              ) : null}
              <Text style={[arenaType.num, { fontSize: 17, lineHeight: 22, color: rec ? C.ink : C.faint }]}>
                {rec ? groupDigits(rec.score) : '—'}
              </Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

/* ─── One game: title + one value line, ~60pt, no icon ─── */
function GameRow({
  id, isCreole, weekly, record, onPress,
}: { id: string; isCreole: boolean; weekly: boolean; record: number | undefined; onPress: () => void }) {
  const g = GAMES.find((x) => x.id === id)!;
  const name = isCreole ? g.nameHt : g.name;
  const v = GAME_VALUE[g.id];
  const value = [
    v ? (isCreole ? v[1] : v[0]) : null,
    NO_MINUTES.has(g.id) ? null : `${g.minutes} min`,
    record != null ? (isCreole ? `rekò ${record}` : `record ${record}`) : null,
    weekly ? `XP ×${WEEKLY_GAME_XP_MULTIPLIER}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${value}${weekly ? (isCreole ? '. Jwèt semèn nan' : '. Jeu de la semaine') : ''}`}
      pressedScale={1}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: C.ink }}>{name}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: C.faint, fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
      <ChevronRight color={C.faint} size={20} />
    </PressableScale>
  );
}

/** The hub's segments: underlined tabs, as on the website (bd Tabs). */
function HubSegments({ options, value, onChange }: { options: { key: HubTab; label: string }[]; value: HubTab; onChange: (k: HubTab) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 22, marginHorizontal: SIDE, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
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
            style={{ minHeight: 44, justifyContent: 'center', marginBottom: -1, borderBottomWidth: 2, borderBottomColor: on ? C.signal : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: on ? C.ink : C.muted }}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ─── Hub ─── */
export default function JeuxHub({ onSelectGame, onStartTrivia, onStartDaily, onRematch }: JeuxHubProps) {
  const { profile, level, isAuthed, daily } = useTrivia();
  const { streak } = useStreak();
  const navigation = useNavigation<any>();
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const openAuth = (tab: 'signin' | 'signup') => { setActiveTab(tab); toggleAuthModal(); };
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [tab, setTab] = useState<HubTab>('arene');
  useColorScheme(); // re-render on a theme switch (arenaBoard reads it live)
  // Invite/referral sheet — the SAME component ProfileScreen opens.
  const [inviteOpen, setInviteOpen] = useState(false);

  const highScores: Record<string, number> = profile?.games?.highScores || {};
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

  // One records fetch feeds the Records segment.
  const [records, setRecords] = useState<Record<string, GameRecord>>({});
  const [recordsLoading, setRecordsLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    getGameRecords()
      .then((r: Record<string, GameRecord>) => { if (alive) setRecords(r || {}); })
      .finally(() => { if (alive) setRecordsLoading(false); });
    return () => { alive = false; };
  }, []);

  // Jeu de la semaine — rotates on the leaderboard's ISO week (Monday reset).
  const featuredId = weeklyGameId();
  const open = (id: string) => (id === 'trivia' ? onStartTrivia('practice') : onSelectGame(id));

  const segs: { key: HubTab; label: string }[] = [
    // The Arena's permanent home (audit #11), first — the website's tab is
    // "Arène" and lands on the hub.
    { key: 'arene', label: t('Jouer', 'Jwe') },
    { key: 'jouer', label: t('Jeux', 'Jwèt') },
    { key: 'classement', label: t('Classement', 'Klasman') },
    { key: 'records', label: t('Records', 'Rekò') },
  ];

  // 16pt under the sticky tabs; the bottom clears the floating tab bar (+ the BottomAction when shown).
  const insets = useSafeAreaInsets();
  const barSpace = tabBarSpace(insets.bottom) + 16;
  const scrollPad = { paddingHorizontal: SIDE, paddingTop: 16, paddingBottom: barSpace };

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

      {/* Solid header band: content scrolls under a white bar; ONE hairline (the segments' own, round 6). */}
      <View style={{ backgroundColor: C.bg, zIndex: 2 }}>
        <HubSegments options={segs} value={tab} onChange={setTab} />
      </View>

      {/* ── Arène — the hub ── */}
      {tab === 'arene' && (
        // The arcade owns its scroll view and pins "Jouer une partie" at the bottom (round 6).
        <ArenaArcade
          onPractice={() => onStartTrivia('practice')}
          onDuel={() => onStartTrivia('challenge')}
          onMiniGames={() => setTab('jouer')}
          paddingTop={8}
        />
      )}

      {/* ── Jeux ── */}
      {tab === 'jouer' && (
        <ScrollView contentContainerStyle={scrollPad} showsVerticalScrollIndicator={false}>
          {/* What came back from the duels you sent — nothing until an
              opponent has actually played one. */}
          <DuelResults isCreole={isCreole} onRematch={onRematch} />

          <SectionHead title={t('Tous les jeux', 'Tout jwèt yo')} />
          <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
            {/* The Défi du jour leads the list (round 6: no separate "Aujourd’hui" section). */}
            <DailyChallengeBanner daily={daily} isCreole={isCreole} onStart={onStartDaily} variant="row" style={{ borderTopWidth: 0 }} />
            {GAMES.map((g) => (
              <GameRow
                key={g.id}
                id={g.id}
                isCreole={isCreole}
                weekly={g.id === featuredId}
                record={highScores[g.id]}
                onPress={() => open(g.id)}
              />
            ))}
          </View>

          {/* Round 7: one place per feature — "Défier un ami" lives on Arène › Jouer,
              the leaderboard on Home + Classement. What stays: invite and share (signed in). */}
          {isAuthed ? (
            <>
              <SectionHead title={t('Avec tes amis', 'Ak zanmi ou')} style={{ marginTop: SECTION_GAP }} />
              <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
                <NightRow
                  title={t('Inviter des amis', 'Envite zanmi')}
                  meta={t('+1 gel de série chacun', '+1 jèl seri chak')}
                  onPress={() => setInviteOpen(true)}
                />
                {bestPersonal ? (
                  <NightRow
                    title={t('Partager mon meilleur score', 'Pataje pi bon nòt mwen')}
                    meta={`${isCreole ? bestPersonal.game.nameHt : bestPersonal.game.name} · ${bestPersonal.score}`}
                    onPress={() => {
                      void shareScore({
                        title: isCreole ? bestPersonal.game.nameHt : bestPersonal.game.name,
                        score: bestPersonal.score,
                        lang: isCreole ? 'ht' : 'fr',
                      });
                    }}
                  />
                ) : null}
              </View>
            </>
          ) : null}

          {!isAuthed ? (
            <View style={{ marginTop: 24, alignItems: 'flex-start' }}>
              <NightLink label={t('Se connecter', 'Konekte')} onPress={toggleAuthModal} />
            </View>
          ) : null}
        </ScrollView>
      )}

      {/* ── Records ── */}
      {tab === 'records' && (
        <ScrollView contentContainerStyle={{ ...scrollPad, paddingTop: 0 }} showsVerticalScrollIndicator={false}>
          <GameRecords isCreole={isCreole} records={records} loading={recordsLoading} highScores={highScores} />
        </ScrollView>
      )}

      {/* ── Classement — the race, then the shared board, embedded ── */}
      {tab === 'classement' && (
        <>
          <ScrollView contentContainerStyle={{ ...scrollPad, paddingBottom: barSpace + (isAuthed ? 0 : BOTTOM_ACTION_HEIGHT_WITH_LINK) }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 24 }}>
              <SchoolRace isCreole={isCreole} />
              <Leaderboard compact={false} maxRows={25} tone="night" />
              <NightLink label={t('Tout le classement', 'Tout klasman an')} onPress={() => navigation.navigate('Leaderboard')} />
            </View>
          </ScrollView>
          {/* Guests may play a quick game; ranking needs an account — the ask lives at the bottom (round 6). */}
          {!isAuthed ? (
            <BottomAction>
              <Button label={t('Créer un compte', 'Kreye yon kont')} onPress={() => openAuth('signup')} fullWidth />
              <Button variant="text" size="sm" label={t('Se connecter', 'Konekte')} onPress={() => openAuth('signin')} fullWidth />
            </BottomAction>
          ) : null}
        </>
      )}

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
