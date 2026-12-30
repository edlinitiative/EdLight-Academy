/**
 * Mon école locked state (P4-R5, Ted: "immersive and premium"): the forest
 * scene continues below the hero as one panel, in the near-hill green (one
 * tonal step lighter than the ground), so the header and the seats read as
 * one place.
 *
 *   0 / 5 élèves actifs                 22 cream, the ONE headline
 *   pour classer l'école dans l'Arène   15 cream-muted (what the target opens)
 *   ⚇ ⚇ ⚇ ⚇ ⚇                           28pt person seats, all FILLED glyphs:
 *                                       gold per active student, cream at 30 %
 *                                       for a seat still free
 *
 * R7: the panel carries no button; the page's one action (Inviter mes
 * camarades) is the unlock block below it. Seats are silhouettes, never
 * hollow rings or outlines. Filled seats pop in one after the other
 * (reduce-motion: none).
 */
import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, useTheme } from '../../theme/theme';
import PopIn from '../ui/PopIn';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withRepeat, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useReduceMotion } from '../../utils/motion';
import { SCHOOL_FOREST as F } from './SchoolHero';

export const SEAT_SIZE = 28;

/** Opacity of a free seat's cream fill (a filled glyph, never an outline). */
export const SEAT_FREE_OPACITY = 0.3;

/** A small person: head + shoulders, drawn on a 28 grid, always filled. */
export function SeatFigure({ on, size = SEAT_SIZE }: { on: boolean; size?: number }) {
  const fill = on ? F.gold : F.cream;
  const op = on ? 1 : SEAT_FREE_OPACITY;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Circle cx={14} cy={9} r={5.5} fill={fill} fillOpacity={op} />
      <Path d="M4.25 25.5c0-5.6 4.35-9.5 9.75-9.5s9.75 3.9 9.75 9.5Z" fill={fill} fillOpacity={op} />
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

export default function SchoolSeatsPanel({ headline, count, target, goal, accessibilityLabel }: {
  /** "0 / 5 élèves actifs". */
  headline: string;
  count: number;
  target: number;
  /** What the target opens, e.g. "pour classer l'école dans l'Arène". */
  goal: string;
  accessibilityLabel: string;
}) {
  const { isDark } = useTheme();
  const filled = Math.min(count, target);
  return (
    <View testID="school-seats-panel" style={{ backgroundColor: F.near, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 22,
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
    </View>
  );
}
