/**
 * The full-screen session footer (premium pass r6, binding spec for exam, quiz
 * and chapter test): a white bar with a top hairline, one 52pt row inside.
 * Secondary = ink-blue text, left-aligned on the 16pt margin. Primary = the
 * right half, square azureFill; disabled keeps the same width as a
 * colors.surface fill with a colors.faint label (r8).
 */
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import Button, { BUTTON_HEIGHTS } from '../ui/Button';

export type FooterAction = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
};

export default function SessionFooter({ primary, secondary, bottomInset = 0 }: {
  primary: FooterAction;
  secondary?: FooterAction | null;
  /** Extra bottom padding (safe-area inset) when the host doesn't pad itself. */
  bottomInset?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16,
        paddingTop: 8, paddingBottom: Math.max(bottomInset, 8),
        backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
      }}
    >
      <View style={{ flex: 1, minHeight: BUTTON_HEIGHTS.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {secondary ? (
          <Pressable
            onPress={secondary.disabled ? undefined : secondary.onPress}
            disabled={secondary.disabled}
            accessibilityRole="button"
            accessibilityLabel={secondary.accessibilityLabel || secondary.label}
            accessibilityState={{ disabled: !!secondary.disabled }}
            hitSlop={8}
          >
            {({ pressed }) => (
              <View style={{ height: BUTTON_HEIGHTS.lg, justifyContent: 'center', paddingRight: 12 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: secondary.disabled ? colors.faint : colors.azure, opacity: pressed ? 0.6 : 1 }}>
                  {secondary.label}
                </Text>
              </View>
            )}
          </Pressable>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        {primary.disabled ? (
          // Disabled primary (r8): same width, surface fill, faint label.
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={primary.accessibilityLabel || primary.label}
            accessibilityState={{ disabled: true }}
            style={{ minHeight: BUTTON_HEIGHTS.lg, borderRadius: 0, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={2} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.faint }}>{primary.label}</Text>
          </View>
        ) : (
          <Button
            label={primary.label}
            accessibilityLabel={primary.accessibilityLabel}
            onPress={primary.onPress}
            loading={primary.loading}
            size="lg"
            fullWidth
          />
        )}
      </View>
    </View>
  );
}
