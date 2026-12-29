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
 *   LessonTile   a lesson row's 44pt art in the subject's tone; done = dimmed + small check
 *   MetaStatus   a row meta line: "Vidéo / 8 min / ● Terminé" (StatusTag at the end)
 *   ClassChips   quiet 32pt class chips (NS I…NS IV), one control style per screen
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
import IllustrationTile, { SubjectTile } from '../illustrations/IllustrationTile';
import type { IllustrationTone } from '../illustrations/palette';
import StatusTag, { type StatusState } from '../ui/StatusTag';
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
/** Main's section rhythm (bd SECTION_GAP): the shipped app's spacing. */
export const COURS_SECTION_TOP = 32;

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
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: COURS_SECTION_TOP, marginBottom: 10 }, style]}>
      <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink }}>{title}</Text>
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
export function Still({ uris, width, aspect = 'wide', subject, topic, name, play, playSize, duration, crop = 0, style }: {
  uris?: readonly string[];
  /** Chapter / lesson title: picks the subject's drawing variant (maths) and the composition. */
  topic?: string | null;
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
        <IllustrationCover name={name} subject={name ? undefined : subject} topic={topic} width={width} aspect={aspect} style={{ borderRadius: 0 }} />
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
    ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }}>{meta}</Text>
    : meta;
  return (
    <Press
      onPress={disabled ? undefined : onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityState={disabled ? { disabled: true } : undefined}
      accessibilityLabel={accessibilityLabel ?? [title, typeof meta === 'string' ? meta : ''].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 60,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1,
      })}
    >
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: disabled ? colors.muted : colors.ink }}>{title}</Text>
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

/* ── Lesson tile ───────────────────────────────────────────────────────── */
/**
 * A lesson row's art (R2): the type drawing (video, exercise, activity) in
 * the course subject's tone. A watched lesson keeps it, dimmed to 60 %, with
 * a 16pt check badge at its bottom-right: done reads, but never outweighs
 * the page.
 */
export function LessonTile({ name, tone, subject, topic, done, size = ROW_ART }: {
  /** A section drawing in `tone`; without it, the subject's drawing (by `topic`). */
  name?: IllustrationName; tone?: IllustrationTone; subject?: unknown; topic?: string | null; done?: boolean; size?: TileSize;
}) {
  const { colors } = useTheme();
  const dim = done ? { opacity: 0.6 } : undefined;
  return (
    <View style={{ width: size, height: size }}>
      {name
        ? <IllustrationTile name={name} tone={tone} size={size} style={dim} />
        : <SubjectTile subject={subject} topic={topic} size={size} style={dim} />}
      {done ? (
        <View style={{
          position: 'absolute', right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9,
          backgroundColor: colors.successFill, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center',
        }}>
          <Svg width={10} height={10} viewBox="0 0 24 24">
            <Path d="M5 12.5l4.2 4.2L19 7" stroke="#FFFFFF" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

/* ── Meta line with a status ───────────────────────────────────────────── */
/** "Vidéo / 8 min / ● Terminé": plain meta, then the StatusTag after "/". */
export function MetaStatus({ text, state, detail, isCreole }: {
  text?: string | null; state?: StatusState | null; detail?: string | null; isCreole?: boolean;
}) {
  const { colors } = useTheme();
  const meta = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint, fontVariant: ['tabular-nums' as const] };
  if (!state) return text ? <Text numberOfLines={1} style={[meta, { marginTop: 1 }]}>{text}</Text> : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 1, minWidth: 0 }}>
      {text ? <Text numberOfLines={1} style={[meta, { flexShrink: 0 }]}>{`${text} / `}</Text> : null}
      <StatusTag state={state} detail={detail} isCreole={isCreole} style={{ flexShrink: 1 }} />
    </View>
  );
}

/* ── Class chips ───────────────────────────────────────────────────────── */
/**
 * A quiet row of 32pt chips (the segmented control's thumb style without its
 * track): a class filter under the page's one segmented control, so the
 * screen never stacks two control styles.
 */
export function ClassChips<K extends string>({ options, value, onChange, style }: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', gap: 6 }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.surface : 'transparent' }}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3}
              style={{ fontFamily: on ? fonts.bold : fonts.regular, fontSize: 13, lineHeight: 17, color: on ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── Row still ─────────────────────────────────────────────────────────── */
/** Row video thumbnail: 78 × 44 (16:9 at the 44pt row-art height). */
export const ROW_STILL_W = 78;

/**
 * A video row's leading image (owner direction: real thumbnails, as main
 * showed them): the lesson's still at 78 × 44, the pastel cover only when no
 * real frame exists. Done = dimmed 60 % with the small check, like LessonTile.
 */
export function RowStill({ uris, subject, topic, name, done, duration, crop }: {
  uris: readonly string[]; subject?: unknown; topic?: string | null; name?: IllustrationName;
  done?: boolean; duration?: string; crop?: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ width: ROW_STILL_W, height: 44 }}>
      <Still uris={uris} subject={subject} topic={topic} name={name} width={ROW_STILL_W} aspect="wide" crop={crop}
        style={[{ borderRadius: 8 }, done ? { opacity: 0.6 } : null]} />
      {duration && !done ? (
        <View pointerEvents="none" style={{ position: 'absolute', right: 3, bottom: 3, paddingHorizontal: 3, borderRadius: 3, backgroundColor: 'rgba(20,36,64,0.79)' }}>
          <Text maxFontSizeMultiplier={1.1} style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 10, lineHeight: 13, fontVariant: ['tabular-nums'] }}>{duration}</Text>
        </View>
      ) : null}
      {done ? (
        <View style={{
          position: 'absolute', right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9,
          backgroundColor: colors.successFill, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center',
        }}>
          <Svg width={10} height={10} viewBox="0 0 24 24">
            <Path d="M5 12.5l4.2 4.2L19 7" stroke="#FFFFFF" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}
