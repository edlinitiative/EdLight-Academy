/**
 * The full-screen session footer (exam, quiz and chapter test), in the
 * direction A bottom-bar language (Ted, 2026-12-28): secondary = ink-blue
 * text with its icon on the left margin, primary = a 52pt radius-14 ink
 * button with its icon on the right. Stays in the layout flow (not floating)
 * so it rides above the keyboard with the KeyboardAvoidingView around it.
 * A disabled primary keeps its size as a surface fill with a muted label.
 */
import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { useTheme, fonts, radiusA } from '../../theme/theme';

type Icon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;

export type FooterAction = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  icon?: Icon;
};

const HEIGHT = 52;

export default function SessionFooter({ primary, secondary, bottomInset = 0 }: {
  primary: FooterAction;
  secondary?: FooterAction | null;
  /** Extra bottom padding (safe-area inset) when the host doesn't pad itself. */
  bottomInset?: number;
}) {
  const { colors } = useTheme();
  const P = primary.icon;
  const S = secondary?.icon;
  const pOff = !!primary.disabled;
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20,
        paddingTop: 10, paddingBottom: Math.max(bottomInset, 10), backgroundColor: colors.bg,
      }}
    >
      {/* A lone primary (no text action) is centred and full width, never
          pushed right beside an empty half (Ted, 2026-12-28). */}
      {secondary ? <View style={{ flex: 1, minHeight: HEIGHT, justifyContent: 'center', alignItems: 'flex-start' }}>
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
              <View style={{ height: HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, opacity: secondary.disabled ? 0.4 : pressed ? 0.55 : 1 }}>
                {S ? <S color={colors.azure} size={20} strokeWidth={2} /> : null}
                <Text style={{ fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.2, color: colors.azure }}>{secondary.label}</Text>
              </View>
            )}
          </Pressable>
        ) : null}
      </View> : null}
      <View style={{ flex: 1 }}>
        <Pressable
          onPress={pOff || primary.loading ? undefined : primary.onPress}
          disabled={pOff}
          accessibilityRole="button"
          accessibilityLabel={primary.accessibilityLabel || primary.label}
          accessibilityState={{ disabled: pOff, busy: !!primary.loading }}
        >
          {({ pressed }) => (
            <View style={{
              height: HEIGHT, borderRadius: radiusA.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
              backgroundColor: pOff ? colors.surface : colors.azureFill, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
            }}>
              {primary.loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  {P ? <P color={pOff ? colors.faint : '#FFFFFF'} size={20} strokeWidth={2.25} /> : null}
                  <Text maxFontSizeMultiplier={2} numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.2, color: pOff ? colors.faint : '#FFFFFF' }}>{primary.label}</Text>
                </>
              )}
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}
