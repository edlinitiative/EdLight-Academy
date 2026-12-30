/**
 * Mon école: what the school is doing (R6 item 13). Real sections only,
 * each shown when its data exists (utils/schoolInsights):
 *
 *   Records de l'école    games whose community record a classmate holds
 *   Écoles près de toi    the schools of your city on this week's board
 *   Poster pour l'école   the premade story post (SchoolShareSheet)
 *
 * With neither records nor neighbours, one animated empty state carries the
 * one action (share with your school) instead of the post row.
 */
import React, { useEffect } from 'react';
import { View, Text } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, cancelAnimation, Easing, type SharedValue } from 'react-native-reanimated';
import { Share2 } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { PackRow, PackAction, PackCard } from '../pack/PackKit';
import SectionTitle from '../ui/SectionTitle';
import { IllustrationTile, artFor } from '../illustrations';
import { GameArt } from '../games/gameArt';
import { SchoolCrest } from '../arena/art';
import { GAMES } from '../../data/games';
import { SeatFigure } from './SchoolSeatsPanel';
import { SCHOOL_FOREST as F } from './SchoolHero';
import type { SchoolRecord, NearbySchool } from '../../utils/schoolInsights';
import SchoolStatsSections from './SchoolStatsSections';
import { isEmptyView, type SchoolStatsView } from '../../utils/schoolStatsView';

type T = (fr: string, ht: string) => string;
const nf = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** One seat of the empty state: fades in on its turn of the shared loop. */
function SeatPulse({ k, i, reduce }: { k: SharedValue<number>; i: number; reduce: boolean }) {
  const st = useAnimatedStyle(() => ({ opacity: reduce ? 1 : Math.min(1, Math.max(0.25, k.value * 3 - i)) }));
  return <Animated.View style={st}><SeatFigure on size={22} /></Animated.View>;
}

/** The empty state's art: the school tile bobbing, three seats filling one by one, on a loop. */
function WaitingArt() {
  const reduce = useReduceMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    if (reduce) { k.value = 0; return undefined; }
    k.value = withRepeat(withSequence(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) })), -1, false);
    return () => cancelAnimation(k);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * k.value }] }));
  return (
    <View style={{ alignItems: 'center' }}>
      <Animated.View style={bob}><IllustrationTile name={artFor('arene.ecole')} size={64} /></Animated.View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, padding: 6, borderRadius: CORNER, backgroundColor: F.ground }}>
        {[0, 1, 2].map((i) => <SeatPulse key={i} k={k} i={i} reduce={reduce} />)}
      </View>
    </View>
  );
}

export default function SchoolInsights({ records, nearby, onShare, t, lang, withAction = true, stats = null, onHideMe }: {
  /** The nightly public aggregate (Ce qu'on étudie, Par classe, Les meilleurs…), when the school has one. */
  stats?: SchoolStatsView | null;
  /** "Me masquer" under Les meilleurs de l'école (the viewer is listed). */
  onHideMe?: () => void;
  records: SchoolRecord[];
  /** False when the page already carries the share action (the locked seats panel). */
  withAction?: boolean;
  nearby: NearbySchool[];
  onShare: () => void;
  t: T;
  lang: 'fr' | 'ht';
}) {
  const { colors } = useTheme();
  const empty = !records.length && !nearby.length && isEmptyView(stats);
  return (
    <View testID="school-insights">
      <SchoolStatsSections view={stats} onHideMe={onHideMe} t={t} />
      {records.length ? (
        <>
          <SectionTitle title={t('Records de l’école', 'Rekò lekòl la')} />
          {records.map((r, i) => {
            const g = GAMES.find((x) => x.id === r.gameId);
            const name = g ? (lang === 'ht' ? g.nameHt : g.name) : r.gameId;
            return (
              <PackRow key={r.gameId} testID={`school-record-${r.gameId}`} tile={<GameArt gameId={r.gameId} size={44} />} title={name}
                subtitle={`${r.holder}${r.isMe ? t(' (toi)', ' (ou)') : ''} / ${nf(r.score)} pts`} last={i === records.length - 1}
                accessibilityLabel={t(`${name}, record de ${r.holder}, ${r.score} points`, `${name}, rekò ${r.holder}, ${r.score} pwen`)} />
            );
          })}
        </>
      ) : null}

      {nearby.length ? (
        <>
          <SectionTitle title={t('Écoles près de toi', 'Lekòl toupre ou')} />
          {nearby.map((s, i) => (
            <PackRow key={s.key} testID={`school-nearby-${i}`} tile={<View style={{ width: 44, alignItems: 'center' }}><SchoolCrest name={s.name} size={40} shape="heater" /></View>}
              title={s.name}
              subtitle={`${s.mine ? t('Ton école / ', 'Lekòl ou / ') : ''}${t(`${s.players} joueur${s.players > 1 ? 's' : ''}`, `${s.players} jwè`)} / ${nf(s.xp)} XP`}
              value={<Text style={{ fontFamily: fonts.heading, fontSize: 17, color: s.mine ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>}
              last={i === nearby.length - 1}
              accessibilityLabel={`${i + 1}, ${s.name}${s.mine ? t(', ton école', ', lekòl ou') : ''}, ${s.players}, ${nf(s.xp)} XP`} />
          ))}
        </>
      ) : null}

      {!withAction ? null : empty ? (
        <PackCard testID="school-empty" style={{ marginTop: 28, alignItems: 'center', paddingVertical: 24 }}>
          <WaitingArt />
          <Text style={{ marginTop: 16, textAlign: 'center', fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink }}>
            {t('Fais venir ta classe', 'Fè klas ou vini')}
          </Text>
          <PackAction testID="school-empty-share" icon={Share2} label={t('Partager pour l’école', 'Pataje pou lekòl la')} onPress={onShare} style={{ marginTop: 16, alignSelf: 'stretch' }} />
        </PackCard>
      ) : (
        <>
          <SectionTitle title={t('Poster pour l’école', 'Poste pou lekòl la')} />
          <PackRow testID="school-row-share" art={artFor('ecole.champion')} title={t('Story WhatsApp ou Instagram', 'Story WhatsApp oswa Instagram')}
            subtitle={t('Image et texte prêts', 'Imaj ak tèks pare')} onPress={onShare} last />
        </>
      )}
    </View>
  );
}
