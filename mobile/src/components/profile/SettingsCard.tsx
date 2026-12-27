/**
 * Profil settings on the Boards system: a section title, then ONE sheet of
 * hairline rows (the website's /profile settings list). No card, no fill, no
 * row icons; a row's action is its chevron or its control.
 *
 * Shared by the guest and signed-in Profil (and the edit sheet) so every list
 * reads the same.
 */

import React from 'react';
import { View, Text, Switch, StyleProp, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { useTheme } from '../../theme/theme';

export function SettingsCard({
  title,
  children,
  style,
}: {
  title?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, fonts } = useTheme();
  return (
    <View style={style}>
      {title ? (
        <Text
          accessibilityRole="header"
          style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: colors.ink, marginBottom: 10 }}
        >
          {title}
        </Text>
      ) : null}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>{children}</View>
    </View>
  );
}

export function SettingsRow({
  label,
  sublabel,
  value,
  accessory,
  onPress,
  tone,
  sublabelTone,
  chevron,
  accessibilityLabel,
}: {
  /** Accepted for older call sites; Boards rows carry no icon. */
  icon?: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  label: string;
  sublabel?: string | null;
  /** Right-aligned muted value ("Activées", "Français"). */
  value?: string | null;
  /** Right-aligned control (Switch, choice). Replaces value/chevron. */
  accessory?: React.ReactNode;
  onPress?: () => void;
  /** 'danger' paints the label red (account deletion). */
  tone?: 'danger';
  /** 'status' = the sublabel is an essential state: danger tint. */
  sublabelTone?: 'status';
  chevron?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors, fonts, isDark } = useTheme();
  const dangerInk = isDark ? colors.danger : '#B91C1C';
  const ink = tone === 'danger' ? dangerInk : colors.ink;
  const showChevron = chevron ?? (!!onPress && !accessory);

  const body = () => (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 12, gap: 14,
        borderBottomWidth: 1, borderBottomColor: colors.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: ink }}>{label}</Text>
        {sublabel ? (
          <Text
            style={{
              fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 2,
              color: sublabelTone === 'status' ? dangerInk : colors.faint,
            }}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
      {accessory}
      {!accessory && value ? (
        <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, flexShrink: 1, maxWidth: '50%', textAlign: 'right' }}>
          {value}
        </Text>
      ) : null}
      {showChevron ? <ChevronRight color={colors.faint} size={18} strokeWidth={2.2} /> : null}
    </View>
  );

  if (!onPress) return body();
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [label, sublabel, value].filter(Boolean).join(', ')}
    >
      {body()}
    </PressableScale>
  );
}

/**
 * Two or three exclusive choices as underlined text (Boards tabs, not a pill
 * segmented control): "Jour  Nuit", "Kreyòl  Français".
 */
export function SettingsChoice<K extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  accessibilityLabel: string;
}) {
  const { colors, fonts } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={{ flexDirection: 'row', gap: 16 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <PressableScale
            key={o.key}
            onPress={() => onChange(o.key)}
            pressedScale={1}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            accessibilityLabel={o.label}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text
              style={{
                fontFamily: fonts.bold, fontSize: 15, color: on ? colors.ink : colors.faint,
                paddingVertical: 4, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent',
              }}
            >
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** The native switch in the app's colours: azure track, white thumb. */
export function SettingsSwitch({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: colors.surfaceAlt, true: colors.azureFill }}
      thumbColor="#ffffff"
      ios_backgroundColor={colors.surfaceAlt}
      // react-native-web paints the ON thumb from its own prop (teal by default).
      {...({ activeThumbColor: '#ffffff' } as object)}
    />
  );
}
