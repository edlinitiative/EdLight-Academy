/**
 * Mon école locked state (P4-R5, Ted: "immersive and premium"): the forest
 * scene continues below the hero as one panel, in the near-hill green (one
 * tonal step lighter than the ground), so the header and the seats read as
 * one place.
 *
 *   0 / 5 élèves actifs                 22 cream, the ONE headline
 *   pour classer l'école dans l'Arène   15 cream-muted (what the target opens)
 *   ⚇ ⚇ ⚇ ⚇ ⚇                           28pt person seats: cream outline empty,
 *                                       gold filled per active student
 *   [ + Inviter mes camarades ]         44pt, cream fill, forest text
 *
 * Seats are silhouettes, never hollow rings (a ring is a "planned day" in the
 * WeekStrip). Filled seats pop in one after the other (reduce-motion: none).
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { UserPlus } from 'lucide-react-native';
import { fonts, CORNER, useTheme } from '../../theme/theme';
import PopIn from '../ui/PopIn';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withRepeat, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useReduceMotion } from '../../utils/motion';
import { SCHOOL_FOREST as F } from './SchoolHero';

export const SEAT_SIZE = 28;

/** A small person: head + shoulders, drawn on a 28 grid. */
export function SeatFigure({ on, size = SEAT_SIZE }: { on: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Circle cx={14} cy={9} r={5} fill={on ? F.gold : 'none'} stroke={on ? F.gold : F.cream} strokeWidth={1.5} />
      <Path d="M4.75 25.25c0-5.4 4.15-9 9.25-9s9.25 3.6 9.25 9Z" fill={on ? F.gold : 'none'} stroke={on ? F.gold : F.cream} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

/** The next seat to fill breathes softly (R6: an empty state that moves); still under Reduce Motion. */
function NextSeat() {
  const reduce = useReduceMotion();
  const k = useSharedValue(0);
  React.useEffect(() => {
    if (reduce) { k.value = 0; return undefined; }
    k.value = withDelay(600, withRepeat(withSequence(withTiming(1, { duration: 1100 }), withTiming(0, { duration: 1100 })), -1, false));
    return () => cancelAnimation(k);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  const st = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * k.value, transform: [{ scale: 1 + 0.08 * k.value }] }));
  return <Animated.View testID="school-seat-next" style={st}><SeatFigure on={false} /></Animated.View>;
}

export default function SchoolSeatsPanel({ headline, count, target, goal, accessibilityLabel, inviteLabel, inviteA11y, onInvite }: {
  /** "0 / 5 élèves actifs". */
  headline: string;
  count: number;
  target: number;
  /** What the target opens, e.g. "pour classer l'école dans l'Arène". */
  goal: string;
  accessibilityLabel: string;
  inviteLabel: string;
  inviteA11y: string;
  onInvite: () => void;
}) {
  const { isDark } = useTheme();
  const filled = Math.min(count, target);
  return (
    <View testID="school-seats-panel" style={{ backgroundColor: F.near, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24,
      borderBottomWidth: isDark ? 1 : 0, borderBottomColor: F.seam }}>
      <View accessible accessibilityLabel={accessibilityLabel} testID="school-seats">
        <Text testID="school-seats-headline" maxFontSizeMultiplier={1.25}
          style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: F.cream, fontVariant: ['tabular-nums'] }}>
          {headline}
        </Text>
        <Text testID="school-seats-goal" maxFontSizeMultiplier={1.3}
          style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: F.creamMuted }}>
          {goal}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
          {Array.from({ length: target }, (_, i) => (
            i < filled ? (
              <PopIn key={i} delay={120 + i * 70}>
                <View testID="school-seat-on"><SeatFigure on /></View>
              </PopIn>
            ) : (
              <View key={i} testID="school-seat">{i === filled ? <NextSeat /> : <SeatFigure on={false} />}</View>
            )
          ))}
        </View>
      </View>
      <Pressable testID="school-invite" onPress={onInvite} accessibilityRole="button" accessibilityLabel={inviteA11y} hitSlop={4} style={{ marginTop: 20 }}>
        {({ pressed }) => (
          <View style={{ height: 44, borderRadius: CORNER, backgroundColor: F.cream, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.8 : 1 }}>
            <UserPlus color={F.ground} size={18} strokeWidth={2} />
            <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.bold, fontSize: 15, color: F.ground }}>{inviteLabel}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}
