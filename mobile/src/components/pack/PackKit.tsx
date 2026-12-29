/**
 * Ted's design pack (scratchpad/coredesign, 2026-12-28), the pieces the
 * Examens, Arène and Mon école tab roots share. The pack's sizes are mapped
 * onto the app's own type scale (no caps kickers, "/" between details, one
 * 10pt corner, flat fills):
 *
 *   PackHeader   ScreenHeader (W-nav): title (28) + one muted line + avatar (Profil)
 *   PackSection  section title (20) with an optional ink-blue link
 *   PackRow      hairline row led by a 44pt illustration tile (text at x=72)
 *   PackCard     the quiet #F2F5FA block (colors.surface)
 *   PackBar      5pt progress line
 *   Initials     a true circle with one or two initials (no cartoon faces)
 *   PackAction   an inline 48pt button (pack .action / .outline): these tab
 *                roots have no floating bottom bar
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import ScreenHeader from '../ui/ScreenHeader';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { quietGrey } from '../bd';
import { IllustrationTile, type IllustrationName, type IllustrationTone, type TileSize } from '../illustrations';
import { tapLight } from '../../utils/haptics';
import { initialsOf } from './initials';
import Icon from '../ui/Icon';

export { initialsOf };

export const PACK_GUTTER = 20;
/** The one list-row art size (pack .mini 44): gutter 20 + 44 + gap 8 puts the text at x=72. */
export const PACK_ROW_ART: TileSize = 44;
const ROW_GAP = 8;

/** The tab-root header: W-nav's ScreenHeader (title, muted line, icons, avatar = Profil). */
export function PackHeader({ title, subtitle, right, style }: {
  title: string; subtitle?: string | null; right?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return <ScreenHeader title={title} subtitle={subtitle} right={right} style={style} />;
}

export function PackSectionTitle({ title, action, onAction, actionLabel, first, style }: {
  title: string; action?: string; onAction?: () => void; actionLabel?: string; first?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: first ? 20 : 28, marginBottom: 8, minHeight: 32 }, style]}>
      <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={() => { tapLight(); onAction(); }} accessibilityRole="button" accessibilityLabel={actionLabel ?? action} hitSlop={{ top: 8, bottom: 8, left: 12, right: 8 }}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.azure }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A hairline row led by a 44pt illustration tile (pack "Préparez-vous"). */
export function PackRow({ art, tone, tile, title, subtitle, badge, value, onPress, accessibilityLabel, last, testID }: {
  art?: IllustrationName; tone?: IllustrationTone; tile?: React.ReactNode;
  title: string; subtitle?: React.ReactNode; badge?: number; value?: React.ReactNode;
  onPress?: () => void; accessibilityLabel?: string; last?: boolean; testID?: string;
}) {
  const { colors, isDark } = useTheme();
  const body = (pressed: boolean) => (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, paddingVertical: 10, minHeight: 64,
      borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1,
    }}>
      {tile ?? (art ? <IllustrationTile name={art} tone={tone} size={PACK_ROW_ART} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{title}</Text>
        {subtitle ? (typeof subtitle === 'string'
          ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>{subtitle}</Text>
          : subtitle) : null}
      </View>
      {badge != null && badge > 0 ? (
        <View style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: colors.azureSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 13, color: colors.azureInk, fontVariant: ['tabular-nums'] }}>{badge > 99 ? '99+' : String(badge)}</Text>
        </View>
      ) : null}
      {value}
      {onPress ? <Icon as={ChevronRight} color={quietGrey(isDark)} size="md" /> : null}
    </View>
  );
  if (!onPress) return <View testID={testID} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>{body(false)}</View>;
  return (
    <Pressable testID={testID} onPress={() => { tapLight(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

export function PackCard({ children, style, onPress, accessibilityLabel, testID }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string; testID?: string;
}) {
  const { colors } = useTheme();
  const base: ViewStyle = { backgroundColor: colors.surface, borderRadius: CORNER, padding: 14 };
  if (!onPress) return <View testID={testID} style={[base, style]}>{children}</View>;
  return (
    <Pressable testID={testID} onPress={() => { tapLight(); onPress(); }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => <View style={[base, style, { opacity: pressed ? 0.7 : 1 }]}>{children}</View>}
    </Pressable>
  );
}

/** 5pt line, value 0–100, on the surface fill (or the page with onPage). */
export function PackBar({ value, onPage, color, style }: { value: number; onPage?: boolean; color?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const track = onPage ? colors.surface : colors.surfaceAlt;
  return (
    <View style={[{ height: 5, borderRadius: 3, backgroundColor: track, overflow: 'hidden' }, style]}>
      <View style={{ height: 5, width: `${v}%`, borderRadius: 3, backgroundColor: color ?? colors.azure }} />
    </View>
  );
}

/** A true circle with initials (the pack's podium heads, no cartoon faces). */
export function Initials({ name, size = 36, tint, ink }: { name: string; size?: number; tint?: string; ink?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint ?? colors.azureSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: Math.round(size * 0.4), color: ink ?? colors.ink }}>{initialsOf(name)}</Text>
    </View>
  );
}

/** The pack's inline action: 48pt, the 10pt corner. `outline` = the quiet one. */
export function PackAction({ label, icon, onPress, outline, loading, accessibilityLabel, style, testID }: {
  label: string; icon?: LucideIcon; onPress: () => void; outline?: boolean; loading?: boolean;
  accessibilityLabel?: string; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const { colors } = useTheme();
  const ink = outline ? colors.azure : ON_FILL;
  return (
    <Pressable testID={testID} onPress={loading ? undefined : () => { tapLight(); onPress(); }} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ busy: !!loading }} style={style}>
      {/* Styles on the inner view (as PackRow): a style function on this Pressable is not applied in the app. */}
      {({ pressed }) => (
        <View style={{
          minHeight: 48, borderRadius: CORNER, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          backgroundColor: outline ? 'transparent' : colors.azureFill, borderWidth: outline ? 1 : 0, borderColor: colors.border,
          opacity: pressed || loading ? 0.75 : 1,
        }}>
          {loading ? <ActivityIndicator color={ink} /> : icon ? <Icon as={icon} color={ink} size="md" /> : null}
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.15, color: ink }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** White label on the azure fill (the theme has no token for it; ActionBar uses the same). */
const ON_FILL = '#FFFFFF';
