/**
 * The Cours tab's and chapter page's building blocks (P4, Ted's design pack
 * 02-apprendre / 03-cours), px → pt 1:1 where the type ramp allows:
 *
 *   CoursTabs    the pack's compact segmented control (track = surface,
 *                thumb = page white / one step up in dark, 13pt labels)
 *   SectionHead  20pt section title, optional "Tout voir" link in ink blue
 *   Still        a real video still when one loads, else the pastel
 *                IllustrationCover; optional white play disc + duration badge
 *   MediaRow     a list row: leading tile, 15 title, 13 muted meta, chevron,
 *                hairline between rows (none under the last)
 *   ThinBar      the 5pt rounded progress bar
 *
 * One corner (10), flat (no shadow, no border on fills), sentence case, "/".
 */
import React from 'react';
import { View, Text, Image, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { useThumbCandidates } from '../../hooks/useCourseThumb';
import { tapLight } from '../../utils/haptics';
import IllustrationCover, { type CoverAspect } from '../illustrations/IllustrationCover';
import type { IllustrationName } from '../illustrations';
import type { TileSize } from '../illustrations/IllustrationTile';
import { EDGE_TRIM } from './BoardCover';
import { Press } from '../bd';
import Icon from '../ui/Icon';

export const COURS_GUTTER = 20;
/**
 * The one list-row art size (pack `.mini`, 44): with the 12pt gap every row's
 * text starts at the same x in every section.
 */
export const ROW_ART: TileSize = 44;
export const COURS_SECTION_TOP = 24;

/* ── Segmented control ─────────────────────────────────────────────────── */
export function CoursTabs<K extends string>({ options, value, onChange, style }: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', gap: 3, padding: 4, borderRadius: CORNER, backgroundColor: colors.surface }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={{
              flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
              borderRadius: 7, backgroundColor: on ? (isDark ? colors.surfaceAlt : colors.bg) : 'transparent',
            }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3}
              style={{ fontFamily: on ? fonts.bold : fonts.regular, fontSize: 13, lineHeight: 17, color: on ? colors.ink : colors.muted }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── Text tabs (a second-level filter under a segmented control) ──────── */
/** Plain 15pt labels, the active one ink with a 2pt underline: a filter that
 *  sits under the page's segmented control without stacking a second one. */
export function TextTabs<K extends string>({ options, value, onChange, style }: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', gap: 20, borderBottomWidth: 1, borderBottomColor: colors.hairline }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            hitSlop={{ top: 8, bottom: 4, left: 6, right: 6 }}
            style={{ paddingTop: 4, paddingBottom: 8, marginBottom: -1, borderBottomWidth: 2, borderBottomColor: on ? colors.ink : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3}
              style={{ fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 20, color: on ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── Section title ─────────────────────────────────────────────────────── */
export function SectionHead({ title, action, onAction, style }: {
  title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: COURS_SECTION_TOP, marginBottom: 12 }, style]}>
      <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
      {action && onAction ? (
        <Press onPress={() => { tapLight(); onAction(); }} accessibilityRole="link" accessibilityLabel={action}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{action}</Text>
        </Press>
      ) : null}
    </View>
  );
}

/* ── Play disc + duration badge (shared by stills and covers) ──────────── */
function PlayDisc({ size }: { size: number }) {
  // The app's one action colour (azureFill) with a white glyph: a white disc
  // vanished on whiteboard stills.
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size * 0.44} height={size * 0.44} viewBox="0 0 24 24" style={{ marginLeft: size * 0.05 }}>
          <Path d="M7.5 5.2v13.6L18.6 12z" fill="#FFFFFF" />
        </Svg>
      </View>
    </View>
  );
}

function DurationBadge({ label }: { label: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: 6, bottom: 6, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: 'rgba(20,36,64,0.79)' }}>
      <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] }}>{label}</Text>
    </View>
  );
}

const RATIO: Record<CoverAspect, number> = { square: 1, wide: 9 / 16, card: 3 / 4 };

/**
 * A real still (walking the candidate list) or, when none loads, the pastel
 * cover for the subject / illustration. `crop` hides the physics pillarbox.
 */
export function Still({ uris, width, aspect = 'wide', subject, name, play, playSize, duration, crop = 0, style }: {
  uris?: readonly string[];
  width: number;
  aspect?: CoverAspect;
  subject?: unknown;
  name?: IllustrationName;
  play?: boolean;
  playSize?: number;
  duration?: string;
  crop?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const { uri, onError } = useThumbCandidates(uris ?? []);
  const height = Math.round(width * RATIO[aspect]);
  const disc = playSize ?? Math.max(26, Math.min(48, Math.round(height * 0.3)));
  const scale = (crop > 0 ? 1 / (1 - 2 * crop) : 1) * EDGE_TRIM;
  return (
    <View style={[{ width, height, borderRadius: CORNER, overflow: 'hidden', backgroundColor: colors.surface }, style]}>
      {uri ? (
        <Image source={{ uri }} onError={onError} resizeMode="cover"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale }] }} />
      ) : (
        <IllustrationCover name={name} subject={name ? undefined : subject} width={width} aspect={aspect} style={{ borderRadius: 0 }} />
      )}
      {play ? <PlayDisc size={disc} /> : null}
      {duration ? <DurationBadge label={duration} /> : null}
    </View>
  );
}

/**
 * A 3:4 series poster (handoff: "series posters 3:4, only for series"): the
 * designed cover when the catalogue has one, else the pastel scene cropped
 * from a square cover as tall as the poster (sides trimmed, motif centred).
 */
export function Poster({ uris, width, subject, name, style }: {
  uris?: readonly string[];
  width: number;
  subject?: unknown;
  name?: IllustrationName;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const { uri, onError } = useThumbCandidates(uris ?? []);
  const height = Math.round((width * 4) / 3);
  return (
    <View style={[{ width, height, borderRadius: CORNER, overflow: 'hidden', backgroundColor: colors.surface }, style]}>
      {uri ? (
        <Image source={{ uri }} onError={onError} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      ) : (
        <IllustrationCover name={name} subject={name ? undefined : subject} width={height} aspect="square"
          style={{ borderRadius: 0, marginLeft: -Math.round((height - width) / 2) }} />
      )}
    </View>
  );
}

/* ── List row ──────────────────────────────────────────────────────────── */
export function MediaRow({ leading, title, meta, onPress, last, right, accessibilityLabel, disabled }: {
  leading?: React.ReactNode;
  title: string;
  meta?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  right?: React.ReactNode;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const metaNode = typeof meta === 'string'
    ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>{meta}</Text>
    : meta;
  return (
    <Press
      onPress={disabled ? undefined : onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityState={disabled ? { disabled: true } : undefined}
      accessibilityLabel={accessibilityLabel ?? [title, typeof meta === 'string' ? meta : ''].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 56,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline, opacity: pressed ? 0.6 : 1,
      })}
    >
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: disabled ? colors.muted : colors.ink }}>{title}</Text>
        {metaNode}
      </View>
      {right}
      {onPress && !disabled ? <Icon as={ChevronRight} color={colors.faint} size="md" /> : null}
    </Press>
  );
}

/* ── Progress bar ──────────────────────────────────────────────────────── */
export function ThinBar({ pct, color, style }: { pct: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ height: 5, borderRadius: 9, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }, style]}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, borderRadius: 9, backgroundColor: color ?? colors.azure }} />
    </View>
  );
}
