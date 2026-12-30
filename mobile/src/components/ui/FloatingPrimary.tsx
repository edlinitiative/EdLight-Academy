/**
 * FloatingPrimary — a screen's one primary action as a compact button that
 * floats above the tab bar (R6, 2026-12-29; Ted: Accueil's full-width
 * "Mon plan / Reprendre" bar looked odd). Learned from Tikèm/Tikra: one
 * primary per screen, small, no band behind it, no second action beside it.
 *
 *   <FloatingPrimary label="Reprendre" icon={Play} onPress={…} />
 *
 * Right-aligned on the 20pt gutter, 48pt tall, hugging its label; flat (R7:
 * no shadow, a hairline in dark), no white band. Position it inside a
 * full-screen absolute container (it pins itself to the bottom).
 */
import React from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { tabBarSpace } from '../../navigation/tabBarSpace';
import AppIcon from './Icon';

export const FLOATING_PRIMARY_HEIGHT = 48;

export interface FloatingPrimaryProps {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Sits above the floating tab bar (default). False on a pushed screen. */
  tabBar?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function FloatingPrimary({
  label, icon, onPress, loading, disabled, accessibilityLabel, tabBar = true, style, testID,
}: FloatingPrimaryProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tabBar ? tabBarSpace(insets.bottom) : Math.max(insets.bottom, 12) + 8;
  const off = !!disabled || !!loading;
  return (
    <View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, right: 0, bottom, paddingHorizontal: 20, alignItems: 'flex-end' }, style]}>
      <Pressable
        testID={testID}
        onPress={off ? undefined : onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: off, busy: !!loading }}
        style={{ maxWidth: '100%' }}
      >
        {({ pressed }) => (
          <View style={{
            height: FLOATING_PRIMARY_HEIGHT, paddingHorizontal: 20, borderRadius: CORNER,
            flexDirection: 'row', alignItems: 'center', gap: 8,
            backgroundColor: disabled ? colors.surfaceAlt : colors.azureFill,
            opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.97 : 1 }],
            // R7 flat rule: no shadow; a hairline separates it from the page in dark.
            borderWidth: isDark ? StyleSheet.hairlineWidth : 0, borderColor: colors.border,
          }}>
            {loading ? <ActivityIndicator size="small" color="#FFFFFF" />
              : icon ? <AppIcon as={icon} color={disabled ? colors.muted : '#FFFFFF'} size="sm" /> : null}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: disabled ? colors.muted : '#FFFFFF' }}>
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}
