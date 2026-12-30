/**
 * Pieces of the step-by-step Bienvenue flow (WelcomeGradeModal, P4 r5):
 *
 *   StepProgress  thin 3pt bar at the top; the fill glides to the new value.
 *   StepView      the incoming step slides in from the side it comes from
 *                 (a short spring, ~220ms) and fades up; Reduce Motion → a
 *                 plain 150ms fade.
 *   OptionCard    one large tappable answer: radius 10, flat, 56–64pt, an
 *                 optional 40pt illustration, label 15 medium, optional meta
 *                 13, and a quiet selected state (tonal wash + check).
 */
import React, { useEffect, useLayoutEffect } from 'react';
import { View, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { Check } from 'lucide-react-native';
import { useTheme, CORNER } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { IllustrationTile } from '../illustrations';
import type { IllustrationName } from '../illustrations/registry';

export function StepProgress({ value, onPhoto = false }: { value: number; onPhoto?: boolean }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const w = useSharedValue(value);
  useEffect(() => {
    w.value = reduce ? value : withTiming(value, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [value, reduce, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, w.value)) * 100}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height: 3, borderRadius: 2, backgroundColor: onPhoto ? 'rgba(255,255,255,0.35)' : colors.hairline, overflow: 'hidden' }}
    >
      <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: onPhoto ? '#FFFFFF' : colors.azure }, fill]} />
    </View>
  );
}

/** Re-runs its entrance whenever `stepKey` changes. dir 1 = forward (from the right), -1 = back. */
export function StepView({ stepKey, dir, children, style }: {
  stepKey: string; dir: 1 | -1; children: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  // Before paint, so the new step never shows for a frame at full opacity.
  useLayoutEffect(() => {
    if (reduce) {
      x.value = 0;
      o.value = 0;
      o.value = withTiming(1, { duration: 150 });
      return;
    }
    x.value = 36 * dir;
    o.value = 0;
    x.value = withSpring(0, { damping: 22, stiffness: 260, mass: 0.8 });
    o.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: x.value }] }));
  return <Animated.View style={[{ flex: 1 }, style, anim]}>{children}</Animated.View>;
}

export function OptionCard({
  selected, onPress, label, meta, art, a11y, height = 60, center = false, testID,
}: {
  selected: boolean;
  onPress: () => void;
  label: string;
  meta?: string;
  art?: IllustrationName;
  a11y: string;
  /** 56–64pt. */
  height?: number;
  /** Short labels in a grid cell (NS I, 7e): centred, no check column. */
  center?: boolean;
  testID?: string;
}) {
  const { colors, fonts } = useTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      pressedScale={0.97}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={a11y}
      style={{
        flex: center ? 1 : undefined,
        minHeight: height,
        borderRadius: CORNER,
        backgroundColor: selected ? (center ? colors.azureFill : colors.azureSoft) : colors.surface,
        paddingHorizontal: art ? 10 : 16,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: center ? 'center' : 'flex-start',
        gap: 12,
      }}
    >
      {art ? <IllustrationTile name={art} size={40} /> : null}
      <View style={{ flex: center ? undefined : 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.3}
          style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: selected ? (center ? '#FFFFFF' : colors.azureInk) : colors.ink, textAlign: center ? 'center' : 'left' }}
        >
          {label}
        </Text>
        {meta ? (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1 }}>
            {meta}
          </Text>
        ) : null}
      </View>
      {!center ? (
        <View style={{ width: 24, alignItems: 'center' }}>
          {selected ? <Icon as={Check} size="md" color={colors.azureInk} active /> : null}
        </View>
      ) : null}
    </PressableScale>
  );
}
