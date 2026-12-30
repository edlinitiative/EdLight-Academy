/**
 * Mon école, page not open yet (R7, review 6: "one illustrated unlock block
 * + a single invite action instead of three grey locked rows"). One card:
 * the school tile bobbing over three seats filling one by one (the page
 * fills as classmates join; still under Reduce Motion), one title, one line
 * saying what opens, and the page's ONE action.
 *
 *          ⌂                      the school tile, bobbing
 *        ⚇ ⚇ ⚇                    seats filling on a loop
 *   Débloque la page de l'école   17 heading
 *   Objectif, meilleurs, stats    15 muted, one line
 *   [ Inviter mes camarades ]     the one primary
 */
import React, { useEffect } from 'react';
import { View, Text } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, cancelAnimation, Easing, type SharedValue } from 'react-native-reanimated';
import type { LucideIcon } from 'lucide-react-native';
import { fonts, CORNER, useTheme } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { IllustrationTile, artFor } from '../illustrations';
import { PackAction, PackCard } from '../pack/PackKit';
import { SeatFigure } from './SchoolSeatsPanel';
import { SCHOOL_FOREST as F } from './SchoolHero';

/** One seat of the art: fades in on its turn of the shared loop. */
function SeatPulse({ k, i, reduce }: { k: SharedValue<number>; i: number; reduce: boolean }) {
  const st = useAnimatedStyle(() => ({ opacity: reduce ? 1 : Math.min(1, Math.max(0.25, k.value * 3 - i)) }));
  return <Animated.View style={st}><SeatFigure on size={22} /></Animated.View>;
}

/** The school tile bobbing, three seats filling one by one, on a loop. */
export function WaitingArt() {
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
    <View style={{ alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={bob}><IllustrationTile name={artFor('arene.ecole')} size={64} /></Animated.View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, padding: 6, borderRadius: CORNER, backgroundColor: F.ground }}>
        {[0, 1, 2].map((i) => <SeatPulse key={i} k={k} i={i} reduce={reduce} />)}
      </View>
    </View>
  );
}

export default function SchoolUnlockBlock({ title, line, actionLabel, actionIcon, onAction, loading, testID }: {
  /** "Débloque la page de l'école". */
  title: string;
  /** What opens, one line ("Objectif collectif, meilleurs élèves, stats"). */
  line: string;
  actionLabel: string;
  actionIcon?: LucideIcon;
  onAction: () => void;
  loading?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <PackCard testID={testID ?? 'school-unlock'} style={{ alignItems: 'center', paddingTop: 24, paddingBottom: 20 }}>
      <WaitingArt />
      <Text accessibilityRole="header" style={{ marginTop: 16, textAlign: 'center', fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>
        {title}
      </Text>
      <Text numberOfLines={2} style={{ marginTop: 4, textAlign: 'center', fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
        {line}
      </Text>
      <PackAction testID="school-unlock-action" icon={actionIcon} label={actionLabel} onPress={onAction} loading={loading} style={{ marginTop: 16, alignSelf: 'stretch' }} />
    </PackCard>
  );
}
