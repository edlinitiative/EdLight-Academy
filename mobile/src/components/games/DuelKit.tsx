/**
 * DuelKit — "Défier un ami", end to end (Ted, TF build 66 item 8: "should be
 * more wholesome — good UX for playing against a friend").
 *
 * The duel is asynchronous and link-based (api/challenges/*): you play 5
 * questions of one theme, send a link (or its 8-letter code), your friend plays
 * the SAME questions once, the better score wins (+20 XP). This kit gives every
 * leg of that a real screen, from real data only:
 *
 *  DuelSetup       the entry: navy band ("how it works" in three steps), a code
 *                  field for a duel you received, your duels waiting for an
 *                  answer (resend), the friends you played (record + rematch),
 *                  the results that came back, then the theme grid.
 *  DuelSendPanel   right after your round: the duel is ready — the code, "En
 *                  attente de ton ami", WhatsApp / any app, the expiry.
 *  DuelFaceOff     the head-to-head block (two faces, both scores, the winner's
 *                  crown) used by the received card and the results.
 *
 * Filled surfaces only (no outline containers), "/" separators, tu voice.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown, LogIn, MessageCircle, Send, Share2 } from 'lucide-react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import useStore from '../../contexts/store';
import { useMyChallenges } from '../../hooks/useMyChallenges';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import { buildChallengeShareMessage, type Challenge } from '../../services/challengeService';
import { duelOutcome } from '../../utils/duels';
import { normalizeDuelCode } from '../../navigation/arenaLinks';
import { CHALLENGE_ROUND } from '../../utils/triviaIntent';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from '../../data/triviaData';
import { mathToText } from '../../utils/mathText';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { tapLight } from '../../utils/haptics';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import SectionTitle from '../ui/SectionTitle';
import { Avatar } from '../arena/art';
import ArenaBandHeader, { ARENA_BAND } from '../arena/ArenaBandHeader';
import { ArenaButton } from '../arena/ArenaKit';
import { GameArt } from './gameArt';
import Flag from './Flag';
import { IconGrid, IconTile } from './IconGrid';

type T = (fr: string, ht: string) => string;
const SIDE = 20;
const DAY = 86_400_000;

/* ── Helpers (pure) ─────────────────────────────────────────────────────── */

export function duelUrl(code: string): string {
  return `https://academy.edlight.org/defi/${code}`;
}

/** "expire dans 3 j" / "expire aujourd'hui" / null when past. */
export function expiryLabel(expiresAt: number, now: number, t: T): string | null {
  if (!expiresAt) return null;
  const left = expiresAt - now;
  if (left <= 0) return null;
  const days = Math.floor(left / DAY);
  return days >= 1 ? t(`expire dans ${days} j`, `ekspire nan ${days} j`) : t('expire aujourd’hui', 'ekspire jodi a');
}

/** The localized theme name of a duel's category id. */
export function themeName(categoryId: string, isCreole: boolean): string {
  const c: any = (TRIVIA_CATEGORIES as any[]).find((x) => x.id === categoryId);
  if (!c) return categoryId;
  return isCreole ? (c.nameHt ?? c.name) : c.name;
}

export interface Rival { key: string; name: string; uid: string | null; avatar?: string; won: number; lost: number; tie: number; lastCategory: string; lastAt: number }

/**
 * The friends you have played, from the duels you sent that came back:
 * your record against each (wins / losses / ties) and the last theme, newest first.
 */
export function rivalsFrom(played: Challenge[]): Rival[] {
  const by = new Map<string, Rival>();
  for (const c of played) {
    if (!c.opponent) continue;
    const key = c.opponent.uid || c.opponent.name || c.code;
    const r = by.get(key) ?? { key, name: c.opponent.name || '', uid: c.opponent.uid || null, avatar: c.opponent.avatar, won: 0, lost: 0, tie: 0, lastCategory: c.categoryId, lastAt: 0 };
    const o = duelOutcome(c);
    if (o === 'won') r.won += 1; else if (o === 'lost') r.lost += 1; else r.tie += 1;
    const at = c.opponent.playedAt || c.createdAt;
    if (at >= r.lastAt) { r.lastAt = at; r.lastCategory = c.categoryId; if (c.opponent.avatar) r.avatar = c.opponent.avatar; if (c.opponent.name) r.name = c.opponent.name; }
    by.set(key, r);
  }
  return [...by.values()].sort((a, b) => b.lastAt - a.lastAt);
}

/** "1 V / 1 N / 1 D" — your record against one friend (labelled, R7). */
export function recordLabel(r: Pick<Rival, 'won' | 'lost' | 'tie'>, t: T): string {
  return t(`${r.won} V / ${r.tie} N / ${r.lost} D`, `${r.won} V / ${r.tie} N / ${r.lost} P`);
}

/** Your duels still waiting for a friend (open and not expired), newest first. */
export function waitingDuels(all: Challenge[], now: number): Challenge[] {
  return all.filter((c) => c.status === 'open' && !c.opponent && (!c.expiresAt || c.expiresAt > now));
}

/** Send the duel message to WhatsApp; falls back to wa.me, then the share sheet. */
export async function sendDuelWhatsApp(message: string): Promise<void> {
  const text = encodeURIComponent(message);
  try {
    await Linking.openURL(`whatsapp://send?text=${text}`);
  } catch {
    try { await Linking.openURL(`https://wa.me/?text=${text}`); } catch { await Share.share({ message }).catch(() => undefined); }
  }
}

async function duelMessage(c: { categoryId: string; challengerScore: number; total: number; code: string }, isCreole: boolean) {
  return buildChallengeShareMessage({
    categoryLabel: themeName(c.categoryId, isCreole),
    score: c.challengerScore,
    total: c.total,
    url: duelUrl(c.code),
    lang: isCreole ? 'ht' : 'fr',
  });
}

/* ── Small pieces ───────────────────────────────────────────────────────── */

/** A gently breathing dot for "waiting" (static under Reduce Motion). */
export function WaitingDot({ color, reduce }: { color: string; reduce: boolean }) {
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduce) { k.value = 0; return undefined; }
    k.value = withRepeat(withSequence(withTiming(1, { duration: 1000 }), withTiming(0, { duration: 1000 })), -1, false);
    return () => cancelAnimation(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.4 * (1 - k.value), transform: [{ scale: 1 + k.value * 0.9 }] }));
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: color }, halo]} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

/** One side of a face-off: the face (crowned when they won), the name, the score. */
function Side({ seed, avatar, name, score, total, winner, align }: { seed: string; avatar?: string | null; name: string; score: number | null; total: number; winner: boolean; align: 'left' | 'right' }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <View style={{ width: 72, height: 72 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: ARENA_BAND.glow, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Avatar seed={seed} config={avatar ?? undefined} size={66} mood={winner ? 'celebrating' : 'idle'} />
        </View>
        {winner ? (
          <View accessibilityLabel="Gagnant" style={{ position: 'absolute', [align === 'left' ? 'right' : 'left']: -4, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: ARENA_BAND.gold, alignItems: 'center', justifyContent: 'center' } as any}>
            <Icon as={Crown} color={ARENA_BAND.navy} size="sm" />
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: ARENA_BAND.soft }}>{name}</Text>
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 32, letterSpacing: -0.6, color: winner ? ARENA_BAND.gold : ARENA_BAND.text, fontVariant: ['tabular-nums'] }}>
        {score == null ? '?' : score}
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: ARENA_BAND.soft }}>{` / ${total}`}</Text>
      </Text>
    </View>
  );
}

/**
 * The head-to-head block on the navy: you on the left, them on the right,
 * both scores ("?" until played), a crown on the winner, one verdict line.
 */
export function DuelFaceOff({ left, right, total, verdict, footer, testID, onNavy = false }: {
  left: { seed: string; avatar?: string | null; name: string; score: number | null };
  right: { seed: string; avatar?: string | null; name: string; score: number | null };
  total: number;
  verdict?: string | null;
  footer?: React.ReactNode;
  testID?: string;
  /** On an all-navy page (R7): the block is a raised tile, not navy-on-navy. */
  onNavy?: boolean;
}) {
  const decided = left.score != null && right.score != null;
  const leftWins = decided && (left.score as number) > (right.score as number);
  const rightWins = decided && (right.score as number) > (left.score as number);
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={[`${left.name} ${left.score ?? '?'} / ${total}`, `${right.name} ${right.score ?? '?'} / ${total}`, verdict].filter(Boolean).join('. ')}
      style={{ padding: 20, gap: 14, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: onNavy ? ARENA_BAND.raised : ARENA_BAND.navy }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Side {...left} total={total} winner={leftWins} align="left" />
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: onNavy ? ARENA_BAND.well : ARENA_BAND.raised, alignItems: 'center', justifyContent: 'center', marginBottom: 40 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: ARENA_BAND.gold }}>VS</Text>
        </View>
        <Side {...right} total={total} winner={rightWins} align="right" />
      </View>
      {verdict ? <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: ARENA_BAND.text, textAlign: 'center' }}>{verdict}</Text> : null}
      {footer}
    </View>
  );
}

/** Three facts on filled tiles: 5 questions / 1 tentative / +20 XP. */
export function DuelFacts({ t, total = CHALLENGE_ROUND, onBand = false, well = false }: { t: T; total?: number; onBand?: boolean; well?: boolean }) {
  const facts = [
    { v: String(total), l: t('questions', 'kesyon') },
    { v: '1', l: t('tentative', 'chans') },
    { v: '+20', l: 'XP' },
  ];
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {facts.map((f) => (
        <View key={f.l} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: CORNER, backgroundColor: well ? ARENA_BAND.well : onBand ? ARENA_BAND.raised : C.surface }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: onBand ? ARENA_BAND.text : C.ink, fontVariant: ['tabular-nums'] }}>{f.v}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: onBand ? ARENA_BAND.soft : C.muted }}>{f.l}</Text>
        </View>
      ))}
    </View>
  );
}

/* ── DuelSetup — the entry ──────────────────────────────────────────────── */

export interface DuelSetupProps {
  /** The themes in display order (the suggested one first). */
  categories: any[];
  recommendedId: string | null;
  onSelect: (categoryId: string) => void;
  onBack: () => void;
  isAuthed: boolean;
  onSignIn?: () => void;
  isCreole: boolean;
  /** Opened from Mes amis › Défier: the duel is for this friend. Duels stay
   *  link-based (the API has no addressee), so this names them in the flow. */
  friend?: DuelFriend | null;
}

/** The friend a duel is for (from Mes amis: uid + public alias only). */
export interface DuelFriend { uid: string; alias: string | null }
export function cleanDuelFriend(v: unknown): DuelFriend | null {
  const f = v as { uid?: unknown; alias?: unknown } | null;
  if (!f || typeof f.uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(f.uid)) return null;
  return { uid: f.uid, alias: typeof f.alias === 'string' && f.alias.trim() ? f.alias.trim().slice(0, 40) : null };
}

export function DuelSetup({ categories, recommendedId, onSelect, onBack, isAuthed, onSignIn, isCreole, friend = null }: DuelSetupProps) {
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { challenges, played } = useMyChallenges();
  const [now] = useState(() => Date.now());
  const waiting = useMemo(() => waitingDuels(challenges, now).slice(0, 3), [challenges, now]);
  const rivals = useMemo(() => rivalsFrom(played).slice(0, 8), [played]);
  const results = played.slice(0, 3);
  const [code, setCode] = useState('');
  const validCode = normalizeDuelCode(code);
  const pick = (id: string) => (!isAuthed && onSignIn ? onSignIn() : onSelect(id));

  const resend = async (c: Challenge) => {
    tapLight();
    const message = await duelMessage(c, isCreole);
    await Share.share({ message }).catch(() => undefined);
  };

  const friendName = friend ? friend.alias || t('ton ami', 'zanmi w') : null;
  // R7: "how it works" only until the first duel is sent (then it is known).
  const firstUse = challenges.length === 0;
  // R7: the themes come first (the main task); six, then "Tous les thèmes".
  const [allThemes, setAllThemes] = useState(false);
  const shownThemes = allThemes ? categories : categories.slice(0, 6);
  const steps = [
    t('Choisis un thème', 'Chwazi yon tèm'),
    t(`Joue ${CHALLENGE_ROUND} questions`, `Jwe ${CHALLENGE_ROUND} kesyon`),
    friend ? t('Envoie-lui le lien', 'Voye l lyen an') : t('Envoie le lien', 'Voye lyen an'),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ height: insets.top, marginTop: -insets.top, backgroundColor: ARENA_BAND.navy, zIndex: 2 }} />
      <ScrollView
        testID="duel-setup"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ marginHorizontal: -SIDE, marginTop: -insets.top }}>
      <ArenaBandHeader
        testID="duel-band"
        title={t('Défier un ami', 'Defye yon zanmi')}
        line={t('Le meilleur score gagne', 'Pi bon nòt la genyen')}
        art="arena-duel"
        onBack={onBack}
        backLabel={t('Retour à l’Arène', 'Tounen nan Arèn nan')}
      >
        {/* Who this duel is for, when it came from Mes amis. */}
        {friend ? (
          <View testID="duel-friend" accessible accessibilityLabel={t(`Contre ${friendName}`, `Kont ${friendName}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: CORNER, backgroundColor: ARENA_BAND.raised }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: ARENA_BAND.glow, alignItems: 'center', justifyContent: 'center' }}>
              <Avatar seed={friend.uid} size={30} />
            </View>
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: ARENA_BAND.text }}>
              {t('Contre ', 'Kont ')}<Text style={{ fontFamily: fonts.semibold, color: ARENA_BAND.gold }}>{friendName}</Text>
            </Text>
          </View>
        ) : null}
        {/* How it works, in three filled steps (first use only). */}
        {firstUse ? <View testID="duel-steps" style={{ flexDirection: 'row', gap: 8 }}>
          {steps.map((s, i) => (
            <View key={s} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10, borderRadius: CORNER, backgroundColor: ARENA_BAND.raised }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ARENA_BAND.gold, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: ARENA_BAND.navy }}>{i + 1}</Text>
              </View>
              <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 15, color: ARENA_BAND.text }}>{s}</Text>
            </View>
          ))}
        </View> : null}
      </ArenaBandHeader>
        </View>
        {!isAuthed && onSignIn ? (
          <View style={{ marginTop: 20, padding: 16, gap: 12, borderRadius: CORNER, backgroundColor: C.surface }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: C.ink }}>
              {t('Connecte-toi pour envoyer un défi et voir les scores de tes amis.', 'Konekte pou voye yon defi epi wè nòt zanmi w yo.')}
            </Text>
            <ArenaButton label={t('Se connecter', 'Konekte')} icon={<Icon as={LogIn} color={C.onCoral} size="sm" />} onPress={onSignIn} />
          </View>
        ) : null}

        <SectionTitle title={t('Choisis le thème', 'Chwazi tèm nan')} />
        <IconGrid testID="picker-grid" style={{ marginTop: 4 }}>
          {shownThemes.map((cat: any) => {
            const name = isCreole ? (cat.nameHt ?? cat.name) : cat.name;
            const recommended = cat.id === recommendedId;
            return (
              <IconTile
                key={cat.id}
                tid={`picker-theme-${cat.id}`}
                art={cat.id}
                name={name}
                line={recommended ? t('Suggéré', 'Sijere') : undefined}
                lineTone="accent"
                a11y={`${name}${recommended ? t(', suggéré pour ta filière', ', sijere pou filyè w') : ''}`}
                onPress={() => pick(cat.id)}
              />
            );
          })}
        </IconGrid>
        {categories.length > 6 ? (
          <PressableScale testID="duel-all-themes" onPress={() => { tapLight(); setAllThemes((v) => !v); }} pressedScale={0.97} accessibilityRole="button"
            style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: C.signal }}>
              {allThemes ? t('Moins de thèmes', 'Mwens tèm') : t(`Tous les thèmes (${categories.length})`, `Tout tèm yo (${categories.length})`)}
            </Text>
          </PressableScale>
        ) : null}

        {/* The friends you played: your record against each, one tap to a rematch. */}
        {rivals.length ? (
          <>
            <SectionTitle title={t('Tes adversaires', 'Advèsè ou yo')} />
            <ScrollView testID="duel-rivals" horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SIDE }} contentContainerStyle={{ gap: 12, paddingHorizontal: SIDE }}>
              {rivals.map((r) => {
                const name = r.name || t('Un ami', 'Yon zanmi');
                return (
                  <PressableScale
                    key={r.key}
                    onPress={() => { tapLight(); pick(r.lastCategory); }}
                    pressedScale={0.96}
                    accessibilityRole="button"
                    accessibilityLabel={t(`Revanche contre ${name} en ${themeName(r.lastCategory, isCreole)}. ${r.won} victoires, ${r.tie} nuls, ${r.lost} défaites`, `Revanj kont ${name} nan ${themeName(r.lastCategory, isCreole)}. ${r.won} viktwa, ${r.tie} egalite, ${r.lost} defèt`)}
                    style={{ width: 104, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8, borderRadius: CORNER, backgroundColor: C.surface }}
                  >
                    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      <Avatar seed={r.uid || name} config={r.avatar} size={52} />
                    </View>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: C.ink }}>{name}</Text>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: C.muted }}>{recordLabel(r, t)}</Text>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, color: C.signal }}>{t('Revanche', 'Revanj')}</Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        {/* Waiting for an answer: resend the link. */}
        {waiting.length ? (
          <>
            <SectionTitle title={t('En attente', 'An atant')} />
            <View testID="duel-waiting" style={{ borderRadius: CORNER, overflow: 'hidden', backgroundColor: C.surface }}>
              {waiting.map((c, i) => {
                const exp = expiryLabel(c.expiresAt, now, t);
                return (
                  <View key={c.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.bg }}>
                    <GameArt gameId={c.categoryId} size={40} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: C.ink }}>
                        {themeName(c.categoryId, isCreole)}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <WaitingDot color={C.signal} reduce={reduce} />
                        <Text numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.muted }}>
                          {[t(`Ton score ${c.challengerScore}/${c.total}`, `Nòt ou ${c.challengerScore}/${c.total}`), exp].filter(Boolean).join(' / ')}
                        </Text>
                      </View>
                    </View>
                    <PressableScale onPress={() => resend(c)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={t('Renvoyer le lien', 'Voye lyen an ankò')} hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: C.signal }}>{t('Renvoyer', 'Revoye')}</Text>
                    </PressableScale>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {/* What came back: open the head-to-head. */}
        {results.length ? (
          <>
            <SectionTitle title={t('Résultats', 'Rezilta')} />
            <View testID="duel-results" style={{ borderRadius: CORNER, overflow: 'hidden', backgroundColor: C.surface }}>
              {results.map((c, i) => {
                const who = c.opponent?.name || t('Un ami', 'Yon zanmi');
                const o = duelOutcome(c);
                const head = o === 'won' ? t(`Tu as battu ${who}`, `Ou bat ${who}`) : o === 'tie' ? t(`Égalité avec ${who}`, `Egalite ak ${who}`) : t(`${who} t’a battu`, `${who} bat ou`);
                return (
                  <PressableScale
                    key={c.code}
                    onPress={() => { tapLight(); navigation.navigate('Defi', { code: c.code }); }}
                    pressedScale={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={`${head}. ${c.challengerScore} à ${c.opponent?.score ?? 0}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.bg }}
                  >
                    <Avatar seed={c.opponent?.uid || who} config={c.opponent?.avatar} size={40} mood={o === 'lost' ? 'celebrating' : 'idle'} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: C.ink }}>{head}</Text>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.muted, fontVariant: ['tabular-nums'] }}>
                        {themeName(c.categoryId, isCreole)} / {c.challengerScore} - {c.opponent?.score ?? 0}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: o === 'lost' ? C.coral : C.signal }}>{o === 'lost' ? t('Revanche', 'Revanj') : t('Voir', 'Wè')}</Text>
                  </PressableScale>
                );
              })}
            </View>
          </>
        ) : null}

        {/* A duel you received as a code (read aloud, written on the board). */}
        {isAuthed ? (
          <>
            <SectionTitle title={t('Tu as reçu un code ?', 'Ou resevwa yon kòd ?')} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, paddingLeft: 14, borderRadius: CORNER, backgroundColor: C.surface }}>
              <TextInput
                testID="duel-code-input"
                value={code}
                onChangeText={(s) => setCode(s.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8))}
                placeholder={t('Code à 8 lettres', 'Kòd 8 lèt')}
                placeholderTextColor={C.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                returnKeyType="go"
                onSubmitEditing={() => { if (validCode) navigation.navigate('Defi', { code: validCode }); }}
                accessibilityLabel={t('Code du défi', 'Kòd defi a')}
                style={{ flex: 1, minHeight: 44, fontFamily: code ? fonts.semibold : fonts.regular, fontSize: code ? 17 : 15, letterSpacing: code ? 2 : 0, color: C.ink }}
              />
              <ArenaButton
                label={t('Jouer', 'Jwe')}
                disabled={!validCode}
                onPress={() => { if (validCode) navigation.navigate('Defi', { code: validCode }); }}
              />
            </View>
          </>
        ) : null}

      </ScrollView>
    </View>
  );
}

/* ── DuelSendPanel — the waiting state, right after your round ─────────── */

export function DuelSendPanel({ code, categoryId, score, total, expiresAt, isCreole, friend = null, onNavy = false }: {
  code: string; categoryId: string; score: number; total: number; expiresAt: number; isCreole: boolean;
  /** On an all-navy page (R7): a raised tile, the code in a darker well. */
  onNavy?: boolean;
  /** The friend from Mes amis this duel is for: named in the waiting line. */
  friend?: DuelFriend | null;
}) {
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const reduce = useReduceMotion();
  const me = useStore((s) => s.user);
  const { avatar } = useMyAvatar();
  const exp = expiryLabel(expiresAt, Date.now(), t);
  const msg = () => duelMessage({ categoryId, challengerScore: score, total, code }, isCreole);
  return (
    <View testID="duel-send-panel" style={{ padding: 20, gap: 16, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: onNavy ? ARENA_BAND.raised : ARENA_BAND.navy }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: ARENA_BAND.glow, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Avatar seed={me?.uid || 'toi'} config={avatar} size={48} mood="celebrating" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, letterSpacing: -0.3, color: ARENA_BAND.text }}>{t('Ton défi est prêt', 'Defi ou pare')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <WaitingDot color={ARENA_BAND.gold} reduce={reduce} />
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft }}>
              {[friend?.alias ? t(`En attente de ${friend.alias}`, `N ap tann ${friend.alias}`) : t('En attente de ton ami', 'N ap tann zanmi w'), exp].filter(Boolean).join(' / ')}
            </Text>
          </View>
        </View>
      </View>

      {/* The code, big: it can be read aloud or written on the board. */}
      <View accessible accessibilityLabel={t(`Code du défi : ${code.split('').join(' ')}`, `Kòd defi a : ${code.split('').join(' ')}`)} style={{ alignItems: 'center', paddingVertical: 14, borderRadius: CORNER, backgroundColor: onNavy ? ARENA_BAND.well : ARENA_BAND.raised }}>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft }}>{t('Code du défi', 'Kòd defi a')}</Text>
        <Text selectable maxFontSizeMultiplier={1.2} style={{ marginTop: 2, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: 6, color: ARENA_BAND.gold }}>{code}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PressableScale
          testID="duel-send-whatsapp"
          onPress={async () => { tapLight(); await sendDuelWhatsApp(await msg()); }}
          pressedScale={0.97}
          accessibilityRole="button"
          accessibilityLabel={t('Envoyer sur WhatsApp', 'Voye sou WhatsApp')}
          style={{ flex: 1, minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER, backgroundColor: ARENA_BAND.gold }}
        >
          {/* R7: the Arène's one primary is gold, in every duel state. */}
          <Icon as={MessageCircle} color={ARENA_BAND.navy} size="sm" />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: ARENA_BAND.navy }}>WhatsApp</Text>
        </PressableScale>
        <PressableScale
          testID="duel-send-share"
          onPress={async () => { tapLight(); await Share.share({ message: await msg() }).catch(() => undefined); }}
          pressedScale={0.97}
          accessibilityRole="button"
          accessibilityLabel={t('Envoyer le lien avec une autre app', 'Voye lyen an ak yon lòt app')}
          style={{ flex: 1, minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER, backgroundColor: onNavy ? ARENA_BAND.well : ARENA_BAND.raised }}
        >
          <Icon as={Share2} color={ARENA_BAND.text} size="sm" />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: ARENA_BAND.text }}>{t('Autre app', 'Lòt app')}</Text>
        </PressableScale>
      </View>
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft, textAlign: 'center' }}>
        {t('Tu verras son score ici.', 'W ap wè nòt li isit la.')}
      </Text>
    </View>
  );
}

/* ── DuelQuestions — "Revoir les questions" on the navy (R7) ─────────── */

/** The duel's questions with their right answers (bank order). Null when the draw cannot be read. */
export function duelQuestionRows(categoryId: string, idxs: number[], isCreole: boolean): { q: string; a: string; flag: string | null }[] | null {
  const raw: any[] = (TRIVIA_QUESTIONS as Record<string, any[]>)[categoryId] ?? [];
  if (!idxs?.length || idxs.some((i) => !Number.isInteger(i) || i < 0 || i >= raw.length)) return null;
  return idxs.map((i) => {
    const q = raw[i];
    // The bank stores the options and the right one's index (toPrepared reads the same).
    const opts: string[] = isCreole && Array.isArray(q.optionsHt) ? q.optionsHt : q.options ?? [];
    return { q: mathToText(isCreole ? (q.qHt ?? q.q) : q.q), a: mathToText(String(opts[q.answer] ?? q.options?.[q.answer] ?? '')), flag: q.flag ?? null };
  });
}

/**
 * The questions both of you played, numbered, each with its answer: what fills
 * the page under the head-to-head (only shown once you have played them).
 */
export function DuelQuestions({ categoryId, idxs, isCreole }: { categoryId: string; idxs: number[]; isCreole: boolean }) {
  const t: T = (fr, ht) => (isCreole ? ht : fr);
  const rows = duelQuestionRows(categoryId, idxs, isCreole);
  if (!rows) return null;
  return (
    <View testID="duel-questions" style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: ARENA_BAND.text }}>
        {t('Les questions du défi', 'Kesyon defi a')}
      </Text>
      <View style={{ borderRadius: CORNER, overflow: 'hidden', backgroundColor: ARENA_BAND.raised }}>
        {rows.map((r, i) => (
          <View key={i} accessible accessibilityLabel={`${i + 1}. ${r.q}. ${t('Réponse', 'Repons')} : ${r.a}`}
            style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: ARENA_BAND.navy }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: ARENA_BAND.well, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: ARENA_BAND.gold, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {r.flag ? <Flag emoji={r.flag} width={56} style={{ marginBottom: 6 }} /> : null}
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: ARENA_BAND.text }}>{r.q}</Text>
              <Text style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: ARENA_BAND.soft }}>{r.a}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The send action's icon, for hosts (keeps lucide imports here). */
export const DuelSendIcon = Send;
