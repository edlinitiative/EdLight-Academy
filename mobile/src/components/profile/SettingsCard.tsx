/**
 * Profil settings: a group title, then the group's rows. Premium pass (Ted,
 * 2026-12-28, "look at Tikra and Tikèm"): no card, no fill and no hairline
 * between rows; groups are told apart by the space between them. A row may
 * lead with a small line icon (20pt, ink blue, no tile); a row's action is its
 * chevron or its control.
 *
 * Shared by the guest and signed-in Profil (and the edit sheet) so every list
 * reads the same.
 */

import React from 'react';
import { View, Text, Switch, StyleProp, ViewStyle } from 'react-native';
import { ChevronRight, ChevronDown, ChevronUp } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { Segmented } from '../bd';
import { useTheme } from '../../theme/theme';
import AppIcon from '../ui/Icon';
import SectionTitle from '../ui/SectionTitle';

export function SettingsCard({
  title,
  children,
  style,
}: {
  title?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={style}>
      {title ? (
        // Sweep 12-29: the app's one section title (17 SemiBold).
        <SectionTitle title={title} style={{ marginTop: 0, marginBottom: 4 }} />
      ) : null}
      <View>{children}</View>
    </View>
  );
}

export function SettingsRow({
  icon: Icon,
  label,
  sublabel,
  value,
  valueNode,
  accessory,
  onPress,
  tone,
  sublabelTone,
  chevron,
  expanded,
  valueTone,
  accessibilityLabel,
  chevronInset,
}: {
  /** r12: the small leading line icon (20pt, muted; danger rows in their ink). */
  icon?: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  label: string;
  sublabel?: string | null;
  /** Right-aligned muted value ("Activées", "Français"). */
  value?: string | null;
  /** A visual value (e.g. Matières as subject icons) shown instead of `value`;
   *  keep `value` / `accessibilityLabel` for the words. */
  valueNode?: React.ReactNode;
  /** Right-aligned control (Switch, choice). Replaces value/chevron. */
  accessory?: React.ReactNode;
  onPress?: () => void;
  /** 'danger' paints the label red (account deletion). */
  tone?: 'danger';
  /** 'status' = the sublabel is an essential state: danger tint. */
  sublabelTone?: 'status';
  chevron?: boolean;
  /** A disclosure row ("Autres notifications"): a down / up chevron, and the
   *  expanded state for screen readers. */
  expanded?: boolean;
  /** 'ink' = the value is the row's content (Profil's "À propos de moi"), not a muted aside;
   *  'accent' = the value is an action ("Activer"). */
  valueTone?: 'ink' | 'accent';
  accessibilityLabel?: string;
  /** A row without a chevron among rows with one: keep the value on the
   *  same right edge (the chevron's 18pt, after the same 14pt gap). */
  chevronInset?: boolean;
}) {
  const { colors, fonts, isDark } = useTheme();
  const dangerInk = isDark ? colors.danger : '#B91C1C';
  const ink = tone === 'danger' ? dangerInk : colors.ink;
  const showChevron = chevron ?? (!!onPress && !accessory);

  const body = () => (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 10, gap: 14,
      }}
    >
      {Icon ? <AppIcon as={Icon} size="md" color={tone === 'danger' ? dangerInk : colors.azure} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* Sweep 12-29: row titles 15 Medium (the lighter scale). */}
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: ink }}>{label}</Text>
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
      {!accessory && valueNode ? valueNode : null}
      {!accessory && !valueNode && value ? (
        // R26: one weight for every value; only the colour says default (muted) or set (ink).
        <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: valueTone === 'ink' ? colors.ink : valueTone === 'accent' ? colors.azure : colors.muted, flexShrink: 1, maxWidth: '55%', textAlign: 'right' }}>
          {value}
        </Text>
      ) : null}
      {expanded != null ? (
        expanded
          ? <AppIcon as={ChevronUp} color={isDark ? '#4A5A75' : '#B3BDCC'} size="md" />
          : <AppIcon as={ChevronDown} color={isDark ? '#4A5A75' : '#B3BDCC'} size="md" />
      ) : showChevron ? <AppIcon as={ChevronRight} color={isDark ? '#4A5A75' : '#B3BDCC'} size="md" />
        : chevronInset ? <View style={{ width: 18 }} /> : null}
    </View>
  );

  if (!onPress) return body();
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={1}
      accessibilityRole="button"
      accessibilityState={expanded != null ? { expanded } : undefined}
      accessibilityLabel={accessibilityLabel ?? [label, sublabel, value].filter(Boolean).join(', ')}
    >
      {body()}
    </PressableScale>
  );
}

/**
 * Two or three exclusive choices ("Jour | Nuit", "Kreyòl | Français"): the
 * app's one option control, bd Segmented (#F2F5FA track, white selected
 * segment, no border, no shadow).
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
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      <Segmented items={options} value={value} onChange={onChange} />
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
      // R7: the switch's right edge on the chevrons' (a ChevronRight glyph sits ~6pt inside its box).
      style={{ marginRight: 6 }}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: colors.surfaceAlt, true: colors.azure }}
      thumbColor="#ffffff"
      ios_backgroundColor={colors.surfaceAlt}
      // react-native-web paints the ON thumb from its own prop (teal by default).
      {...({ activeThumbColor: '#ffffff' } as object)}
    />
  );
}
