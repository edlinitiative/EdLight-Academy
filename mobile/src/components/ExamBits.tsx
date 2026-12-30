import { quantityLabel } from '../../../shared/question/layout';
import { Press } from './bd';
/**
 * Small Boards pieces shared by the exam screens (taking, overview, results).
 * They follow src/styles/boards.css: quiet fill controls, a tinted fill for
 * a selection, no outlines, no pills, no shadows.
 */
import { Check, X } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { useTheme, fonts } from '../theme/theme';
import { select } from '../utils/haptics';
import MathText from './MathText';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';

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
          minHeight: small ? 36 : 44, paddingHorizontal: 0, borderRadius: CORNER,
          backgroundColor: 'transparent',
          opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={colors.azure} /> : (
        <>
          {icon}
          <Text maxFontSizeMultiplier={2} style={{ fontFamily: fonts.bold, fontSize: small ? 13 : 15, color: colors.azure }}>{label}</Text>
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
  // Direction A quiz rows (as the Arène QuizPlayer and practice): tonal,
  // radius 14, no border; the chosen row takes a 1.5 ink outline; the letter
  // sits in a 28pt white circle that turns into a ✓ / ✕ circle after correction.
  const okFill = isDark ? colors.successSoft : '#E8F5EE';
  const badFill = isDark ? colors.dangerSoft : '#FCECEC';
  const fill = tone === 'ok' ? okFill : tone === 'bad' ? badFill : selected ? colors.azureSoft : colors.surface;
  const circleBg = tone === 'ok' ? colors.success : tone === 'bad' ? colors.danger : isDark ? colors.bg : '#FFFFFF';
  return (
    <Press
      onPress={() => { select(); onPress(); }}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? { selected } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? (letter ? `${letter}. ${label}` : label)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 14,
        minHeight: 52, paddingVertical: 12, paddingHorizontal: 14, borderRadius: CORNER,
        backgroundColor: fill,
        borderWidth: 1.5, borderColor: !tone && (selected || pressed) ? colors.azure : 'transparent',
      })}
    >
      {letter || tone ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: circleBg, alignItems: 'center', justifyContent: 'center' }}>
          {tone === 'ok' ? <Icon as={Check} color="#FFFFFF" size="sm" />
            : tone === 'bad' ? <Icon as={X} color="#FFFFFF" size="sm" />
              : <Text style={{ fontFamily: fonts.heading, fontSize: 13, color: colors.ink }}>{letter}</Text>}
        </View>
      ) : null}
      {labelNode ? <View style={{ flex: 1 }}>{labelNode}</View> : center ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{label}</Text>
      ) : (
        <View style={{ flex: 1 }}>
          <MathText text={quantityLabel(label) ?? label} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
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
      width: 20, height: 20, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center',
      borderWidth: on ? 0 : 1.5, borderColor: colors.faint, backgroundColor: on ? colors.azureFill : 'transparent',
    }}>
      {on ? <View style={{ width: 9, height: 5, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: '#fff', transform: [{ rotate: '-45deg' }], marginTop: -2 }} /> : null}
    </View>
  );
}
