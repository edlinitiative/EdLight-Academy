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
import { Share2, UserPlus, Trophy, ChevronRight } from 'lucide-react-native';
import { GAMES, GAME_ICONS } from '../../data/games';
import { getGameRecords } from '../../services/leaderboardService';
import { weeklyGameId, WEEKLY_GAME_XP_MULTIPLIER } from '../../utils/weeklyGame';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useStreak } from '../../hooks/useStreak';
import { useLeaderboard } from '../../hooks/useLeaderboard';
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
import { Avatar } from '../arena/art';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import { NightLink, NightRow, NightSection, groupDigits, nightType } from './night';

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
      <NightSection
        title={t('Records de la communauté', 'Rekò kominote a')}
        meta={t('meilleur score par jeu', 'meyè nòt pa jwèt')}
        style={{ marginTop: 20 }}
      />
      <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }} accessibilityLiveRegion={loading ? 'polite' : 'none'}>
        {arcade.map((g) => {
          const rec = records[g.id];
          const Icon = GAME_ICONS[g.id];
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
              <Icon color={C.signal} size={22} strokeWidth={2} />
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

/* ─── One game: a hairline row (website /jeux "Mini-jeux") ─── */
function GameRow({
  id, isCreole, weekly, record, onPress,
}: { id: string; isCreole: boolean; weekly: boolean; record: number | undefined; onPress: () => void }) {
  const g = GAMES.find((x) => x.id === id)!;
  const Icon = GAME_ICONS[g.id];
  const name = isCreole ? g.nameHt : g.name;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${isCreole ? g.descriptionHt : g.description}${weekly ? (isCreole ? ` Jwèt semèn nan, XP fwa ${WEEKLY_GAME_XP_MULTIPLIER}.` : ` Jeu de la semaine, XP fois ${WEEKLY_GAME_XP_MULTIPLIER}.`) : ''}`}
      pressedScale={1}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.hairline }}
    >
      <View style={{ width: 28, paddingTop: 1, alignItems: 'center' }}>
        <Icon color={C.signal} size={22} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: C.ink }}>{name}</Text>
        <Text numberOfLines={2} style={[nightType.meta, { lineHeight: 19, color: C.faint }]}>{isCreole ? g.descriptionHt : g.description}</Text>
        <Text style={[nightType.meta, { fontSize: 13, color: C.faint, fontVariant: ['tabular-nums'] }]}>
          {`~${g.minutes} min`}
          {record != null ? <Text style={{ fontFamily: fonts.bold, color: C.signal }}>{isCreole ? ` · rekò ou ${record}` : ` · ton record ${record}`}</Text> : null}
          {weekly ? <Text style={{ fontFamily: fonts.bold, color: C.gold }}>{isCreole ? ` · Jwèt semèn nan, XP ×${WEEKLY_GAME_XP_MULTIPLIER}` : ` · Jeu de la semaine, XP ×${WEEKLY_GAME_XP_MULTIPLIER}`}</Text> : null}
        </Text>
      </View>
      <ChevronRight color={C.faint} size={18} style={{ marginTop: 2 }} />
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
  const { myRank, myEntry } = useLeaderboard(25);
  const navigation = useNavigation<any>();
  const user = useStore((s) => s.user);
  const { avatar: myAvatar } = useMyAvatar();
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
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
    { key: 'arene', label: t('Arène', 'Arèn') },
    { key: 'jouer', label: t('Jeux', 'Jwèt') },
    { key: 'classement', label: t('Classement', 'Klasman') },
    { key: 'records', label: t('Records', 'Rekò') },
  ];

  const scrollPad = { paddingHorizontal: SIDE, paddingTop: 20, paddingBottom: 120 };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Header: the page title; XP and série as Boards stats. */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingHorizontal: SIDE, paddingTop: 12, paddingBottom: 10 }}>
        <Text accessibilityRole="header" style={[nightType.page, { color: C.ink }]}>{t('L’Arène', 'Arèn nan')}</Text>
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

      <HubSegments options={segs} value={tab} onChange={setTab} />

      {/* ── Arène — the hub ── */}
      {tab === 'arene' && (
        // Full-bleed: the night band runs edge to edge, the arcade pads itself.
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <ArenaArcade
            onPractice={() => onStartTrivia('practice')}
            onDuel={() => onStartTrivia('challenge')}
            onMiniGames={() => setTab('jouer')}
          />
        </ScrollView>
      )}

      {/* ── Jeux ── */}
      {tab === 'jouer' && (
        <ScrollView contentContainerStyle={scrollPad} showsVerticalScrollIndicator={false}>
          {/* Défi du jour — first: the daily XP + streak protector, the one fill. */}
          <DailyChallengeBanner daily={daily} isCreole={isCreole} onStart={onStartDaily} />

          {/* What came back from the duels you sent — nothing until an
              opponent has actually played one. */}
          <DuelResults isCreole={isCreole} onRematch={onRematch} />

          <NightSection title={t('Tous les jeux', 'Tout jwèt yo')} meta={t(`${GAMES.length} disponibles`, `${GAMES.length} disponib`)} />
          <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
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

          <NightSection title={t('Avec tes amis', 'Ak zanmi ou')} />
          <View style={{ borderTopWidth: 1, borderTopColor: C.hairline }}>
            {/* A duel starts from a round: play, then send the same questions. */}
            <NightRow
              leading={<Avatar seed={user?.uid || 'toi'} config={myAvatar} size={36} />}
              title={t('Défier un ami', 'Defye yon zanmi')}
              meta={t('Joue une manche, puis envoie-lui les mêmes questions', 'Jwe yon manch, epi voye menm kesyon yo ba li')}
              onPress={() => onStartTrivia('challenge')}
            />

            {isAuthed ? (
              <NightRow
                leading={<View style={{ width: 36, alignItems: 'center' }}><UserPlus color={C.signal} size={20} /></View>}
                title={t('Inviter des amis', 'Envite zanmi')}
                meta={t('Vous gagnez chacun +1 gel de série et des XP', 'Nou chak genyen +1 jèl seri ak XP')}
                onPress={() => setInviteOpen(true)}
              />
            ) : null}

            {isAuthed && bestPersonal ? (
              <NightRow
                leading={<View style={{ width: 36, alignItems: 'center' }}><Share2 color={C.signal} size={20} /></View>}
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

            {/* My rank — the tab's built-in door to the Classement. */}
            <NightRow
              leading={<View style={{ width: 36, alignItems: 'center' }}><Trophy color={C.signal} size={20} /></View>}
              title={myRank ? t(`Tu es ${myRank}ᵉ cette semaine`, `Ou se ${myRank}yèm semèn sa a`) : t('Classement de la semaine', 'Klasman semèn nan')}
              meta={myRank ? t('Voir le classement complet', 'Wè tout klasman an') : t('Joue pour y apparaître', 'Jwe pou w parèt ladan l')}
              accessibilityLabel={myRank
                ? t(`Tu es ${myRank}e cette semaine. Voir le classement`, `Ou se ${myRank}yèm semèn sa a. Wè klasman an`)
                : t('Voir le classement de la semaine', 'Wè klasman semèn nan')}
              trailing={myRank && myEntry ? (
                <Text style={[arenaType.num, { fontSize: 15, color: C.ink }]}>{groupDigits((myEntry as any).xp ?? 0)} XP</Text>
              ) : undefined}
              onPress={() => setTab('classement')}
            />
          </View>

          {!isAuthed ? (
            <View style={{ marginTop: 28, gap: 8 }}>
              <Text style={[nightType.meta, { color: C.muted, lineHeight: 20 }]}>
                {t('Tu joues sans compte. Connecte-toi pour garder tes XP, ta série et tes records, et les faire compter pour ton école.', 'W ap jwe san kont. Konekte pou kenbe XP ou, seri ou ak rekò ou, epi fè yo konte pou lekòl ou.')}
              </Text>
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
        <ScrollView contentContainerStyle={scrollPad} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 24 }}>
            <SchoolRace isCreole={isCreole} />
            <Leaderboard compact={false} maxRows={25} tone="night" />
            <NightLink label={t('Tout le classement', 'Tout klasman an')} onPress={() => navigation.navigate('Leaderboard')} />
          </View>
        </ScrollView>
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
