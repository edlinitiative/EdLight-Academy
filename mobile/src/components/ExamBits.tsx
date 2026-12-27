import { Press } from './bd';
/**
 * Small Boards pieces shared by the exam screens (taking, overview, results).
 * They follow src/styles/boards.css: quiet fill controls, one ink-blue
 * outline for a selection, no pills, no shadows.
 */
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { useTheme, fonts } from '../theme/theme';
import { select } from '../utils/haptics';
import MathText from './MathText';

/** The web's .bd-btn--quiet: fill ground, ink label. Never the primary. */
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
          minHeight: small ? 36 : 44, paddingHorizontal: small ? 14 : 18, borderRadius: small ? 8 : 10,
          backgroundColor: pressed ? colors.border : colors.surface,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={colors.ink} /> : (
        <>
          {icon}
          <Text maxFontSizeMultiplier={2} style={{ fontFamily: fonts.bold, fontSize: small ? 14 : 15, color: colors.ink }}>{label}</Text>
          {trailingIcon}
        </>
      )}
    </Press>
  );
}

/**
 * One answer option: a quiet fill row. Selected = ink-blue outline on the
 * blue tint, the letter turns blue. No circle, no shadow.
 */
export function OptionRow({
  letter, label, labelNode, selected, onPress, role = 'radio', accessibilityLabel, center, tone,
}: {
  letter?: string; label: string; selected: boolean; onPress: () => void;
  /** Draw the label yourself (e.g. MathRunsText); `label` stays the a11y text. */
  labelNode?: React.ReactNode;
  role?: 'radio' | 'checkbox' | 'button'; accessibilityLabel?: string; center?: boolean;
  /** After correction: 'ok' / 'bad' recolour the outline. */
  tone?: 'ok' | 'bad';
}) {
  const { colors, isDark } = useTheme();
  const ring = tone === 'ok' ? colors.successInk : tone === 'bad' ? colors.dangerInk : colors.azure;
  const on = selected || !!tone;
  return (
    <Press
      onPress={() => { select(); onPress(); }}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? { selected } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? (letter ? `${letter}. ${label}` : label)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 14,
        minHeight: 52, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 8,
        borderWidth: 1.5, borderColor: on ? ring : 'transparent',
        backgroundColor: selected ? (isDark ? colors.azureSoft : '#E8EFFA') : pressed ? colors.border : colors.surface,
      })}
    >
      {letter ? (
        <Text style={{ width: 18, fontFamily: fonts.heading, fontSize: 15, color: selected ? colors.azure : colors.faint }}>{letter}</Text>
      ) : null}
      {labelNode ? <View style={{ flex: 1 }}>{labelNode}</View> : center ? (
        <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: selected ? colors.azure : colors.ink }}>{label}</Text>
      ) : (
        <View style={{ flex: 1 }}>
          <MathText text={label} style={{ fontSize: 16, lineHeight: 23, color: colors.ink }} />
        </View>
      )}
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
