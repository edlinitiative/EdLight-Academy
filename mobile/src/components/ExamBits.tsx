import { Press } from './bd';
/**
 * Small Boards pieces shared by the exam screens (taking, overview, results).
 * They follow src/styles/boards.css: quiet fill controls, a tinted fill for
 * a selection, no outlines, no pills, no shadows.
 */
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { useTheme, fonts } from '../theme/theme';
import { select } from '../utils/haptics';
import MathText from './MathText';

/** The secondary action: ink-blue text only (no fill). Never the primary. */
export function QuietButton({
  label, onPress, icon, trailingIcon, disabled, loading, small, style, accessibilityLabel, testID,
}: {
  label: string; onPress?: () => void; icon?: React.ReactNode; trailingIcon?: React.ReactNode;
  disabled?: boolean; loading?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string; testID?: string;
}) {
  const { colors } = useTheme();
  const off = disabled || loading;
  return (
    <Press
      testID={testID}
      onPress={off ? undefined : onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      hitSlop={small ? { top: 4, bottom: 4 } : undefined}
      style={({ pressed }) => [
        {
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
          minHeight: small ? 36 : 44, paddingHorizontal: 0, borderRadius: 0,
          backgroundColor: 'transparent',
          opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={colors.azure} /> : (
        <>
          {icon}
          <Text maxFontSizeMultiplier={2} style={{ fontFamily: fonts.bold, fontSize: small ? 14 : 15, color: colors.azure }}>{label}</Text>
          {trailingIcon}
        </>
      )}
    </Press>
  );
}

/**
 * One answer option: a quiet fill row, no outline. Selected = the ink-blue
 * tint with ink text; after correction 'ok' = soft green + trailing ✓,
 * 'bad' = soft red + trailing ✕. No circles, no shadows.
 */
export function OptionRow({
  letter, label, labelNode, selected, onPress, role = 'radio', accessibilityLabel, center, tone,
}: {
  letter?: string; label: string; selected: boolean; onPress: () => void;
  /** Draw the label yourself (e.g. MathRunsText); `label` stays the a11y text. */
  labelNode?: React.ReactNode;
  role?: 'radio' | 'checkbox' | 'button'; accessibilityLabel?: string; center?: boolean;
  /** After correction: 'ok' / 'bad' tint the row and add a trailing mark. */
  tone?: 'ok' | 'bad';
}) {
  const { colors, isDark } = useTheme();
  const okFill = isDark ? colors.successSoft : '#E8F5EC';
  const badFill = isDark ? colors.dangerSoft : '#FDECEC';
  const fill = (pressed: boolean) => (tone === 'ok' ? okFill
    : tone === 'bad' ? badFill
    : selected ? colors.azureSoft
    : pressed ? colors.border : colors.surface);
  return (
    <Press
      onPress={() => { select(); onPress(); }}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? { selected } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? (letter ? `${letter}. ${label}` : label)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 14,
        minHeight: 52, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 0,
        backgroundColor: fill(pressed),
      })}
    >
      {letter ? (
        <Text style={{ width: 18, fontFamily: fonts.heading, fontSize: 15, color: colors.muted }}>{letter}</Text>
      ) : null}
      {labelNode ? <View style={{ flex: 1 }}>{labelNode}</View> : center ? (
        <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>{label}</Text>
      ) : (
        <View style={{ flex: 1 }}>
          <MathText text={label} style={{ fontSize: 16, lineHeight: 23, color: colors.ink }} />
        </View>
      )}
      {tone ? (
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontFamily: fonts.bold, fontSize: 17, color: tone === 'ok' ? colors.successInk : colors.dangerInk }}>
          {tone === 'ok' ? '✓' : '✕'}
        </Text>
      ) : null}
    </Press>
  );
}

/** A small check box drawn square, for multi-select rows. */
export function CheckSquare({ on }: { on: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{
      width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center',
      borderWidth: on ? 0 : 1.5, borderColor: colors.faint, backgroundColor: on ? colors.azureFill : 'transparent',
    }}>
      {on ? <View style={{ width: 9, height: 5, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: '#fff', transform: [{ rotate: '-45deg' }], marginTop: -2 }} /> : null}
    </View>
  );
}
