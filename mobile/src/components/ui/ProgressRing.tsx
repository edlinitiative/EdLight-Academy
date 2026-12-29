/**
 * ProgressRing — a compact circular progress indicator (conic-style) drawn with
 * react-native-svg, since RN has no conic-gradient. Used on the Dashboard course
 * rows to show completion % at a glance. Reduce-motion aware: the arc sweeps in
 * on mount unless the user prefers reduced motion, in which case it snaps.
 */

import React, { useEffect } from 'react';
import { View, Text } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useColors, fonts } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ProgressRingProps {
  /** 0–100 */
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  /** Show the percentage in the center. Default true. Ignored when `label` is set. */
  showLabel?: boolean;
  /** Custom centre label, e.g. "2/19" (rendered in the heading face, 15). */
  label?: React.ReactNode;
  /** Arc turns `success` at 100% unless a `color` is given. Default true. */
  successWhenComplete?: boolean;
}

export default function ProgressRing({
  value,
  size = 64,
  strokeWidth = 6,
  color,
  showLabel = true,
  label,
  successWhenComplete = true,
}: ProgressRingProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  const fill = color ?? (successWhenComplete && clamped >= 100 ? colors.success : colors.azure);

  // viewBox is a fixed 100×100 space; the SVG scales to `size`.
  const R = 44;
  const CIRC = 2 * Math.PI * R;
  const target = (clamped / 100) * CIRC;

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = reduceMotion
      ? target
      : withTiming(target, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [target, progress, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDasharray: `${progress.value} ${CIRC}`,
  }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={R} fill="none" stroke={colors.surfaceAlt} strokeWidth={strokeWidth} />
        <AnimatedCircle
          cx={50}
          cy={50}
          r={R}
          fill="none"
          stroke={fill}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          rotation="-90"
          origin="50, 50"
          animatedProps={animatedProps}
        />
      </Svg>
      {label != null ? (
        <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
          {typeof label === 'string' || typeof label === 'number' ? (
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink, letterSpacing: -0.3 }}>
              {label}
            </Text>
          ) : (
            label
          )}
        </View>
      ) : showLabel && (
        <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1.1} style={{ fontFamily: fonts.numeral, fontSize: size * 0.26, fontVariant: ['tabular-nums'], color: clamped > 0 ? fill : colors.faint, letterSpacing: -0.3 }}>
            {clamped}
            <Text style={{ fontFamily: fonts.numeral, fontSize: size * 0.17 }}>%</Text>
          </Text>
        </View>
      )}
    </View>
  );
}
