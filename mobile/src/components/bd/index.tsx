/**
 * Boards: the app's share of the website's design system (src/styles/boards.css),
 * approved by Ted on 2026-12-27. Use these pieces so every screen speaks the
 * same language as academy.edlight.org:
 *
 *   Board       a real handwritten lesson board: sharp, edge to edge
 *   Stats       label above, value below, hairline between
 *   Sheet/Row   one sheet of hairline rows, never a stack of cards
 *   Fill        the one fill block that stands in for cards (square)
 *   TextLink    every action that is not the screen's one primary button
 *   SectionHead a section title with an optional text action
 *   Tabs        underlined tabs
 *
 * One solid primary (ui/Button variant="primary") per screen; everything else
 * is a TextLink or a quiet button.
 */
import React from 'react';
import { View, Text, Image, Pressable, StyleProp, ViewStyle, TextStyle, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme, fonts, radiusA } from '../../theme/theme';
import { ChevronLeft, ChevronRight, LogIn } from 'lucide-react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import useStore from '../../contexts/store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace, FLOATING_BAR_GAP } from '../../navigation/tabBarSpace';
import { CORNER } from '../../theme/theme';
import { normalizePercentUnit } from '../../utils/percent';
import AppIcon, { ICON_BUTTON, iconPx, snapIconSize, type IconSize } from '../ui/Icon';

/* ── Board ─────────────────────────────────────────────────────────────── */
export function Board({
  uri, level, play, progress, crop = 0, style, onPress, accessibilityLabel,
}: {
  uri?: string | null; level?: string; play?: boolean; progress?: number; crop?: number;
  style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const scale = 1 + 2 * crop; // physics frames carry ~5.5% pillarbox bars
  const body = (
    <View style={[{ aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: CORNER, backgroundColor: '#fff' }, style]}>
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale }] }} />
      ) : null}
      {play ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(14,26,51,0.86)', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ marginLeft: 4, width: 0, height: 0, borderLeftWidth: 15, borderLeftColor: '#fff', borderTopWidth: 9, borderTopColor: 'transparent', borderBottomWidth: 9, borderBottomColor: 'transparent' }} />
          </View>
        </View>
      ) : null}
      {level ? (
        <View style={{ position: 'absolute', left: 0, bottom: progress != null ? 4 : 0, backgroundColor: '#0E1A33', paddingHorizontal: 8, paddingVertical: 5 }}>
          <Text style={{ color: '#fff', fontFamily: fonts.heading, fontSize: 13 }}>{level}</Text>
        </View>
      ) : null}
      {progress != null ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: colors.border }}>
          <View style={{ height: 4, width: `${Math.max(0, Math.min(100, progress))}%`, backgroundColor: colors.azure }} />
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>{body}</Pressable>;
}

/* ── Stats ─────────────────────────────────────────────────────────────── */
export function Stats({ items, style }: { items: { label: string; value: string }[]; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row' }, style]}>
      {items.map((it, i) => (
        <View key={it.label} style={i ? { marginLeft: 18, paddingLeft: 18, borderLeftWidth: 1, borderLeftColor: colors.border } : null}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{it.label}</Text>
          <Text style={{ fontFamily: fonts.heading, fontSize: 20, letterSpacing: -0.4, color: colors.ink, marginTop: 2, fontVariant: ['tabular-nums'] }}>{it.value}</Text>
        </View>
      ))}
    </View>
  );
}

/* ── Sheet and rows ────────────────────────────────────────────────────── */
export function Sheet({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ borderTopWidth: 1, borderTopColor: colors.border }, style]}>{children}</View>;
}

export function Row({
  title, subtitle, left, right, onPress, style, accessibilityLabel,
}: {
  title: React.ReactNode; subtitle?: React.ReactNode; left?: React.ReactNode; right?: React.ReactNode;
  onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const inner = (pressed = false) => (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: pressed ? colors.surface : 'transparent' }, style]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string' ? <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }} numberOfLines={2}>{title}</Text> : title}
        {subtitle ? (typeof subtitle === 'string' ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, marginTop: 2 }} numberOfLines={2}>{subtitle}</Text> : subtitle) : null}
      </View>
      {right}
    </View>
  );
  if (!onPress) return inner();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => inner(pressed)}
    </Pressable>
  );
}

/* ── Fill ──────────────────────────────────────────────────────────────── */
export function Fill({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ backgroundColor: colors.surface, padding: 18 }, style]}>{children}</View>;
}

/* ── Text link ─────────────────────────────────────────────────────────── */
export function TextLink({ label, onPress, style, small, accessibilityLabel }: {
  label: string; onPress?: () => void; style?: StyleProp<TextStyle>; small?: boolean; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel || label} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}>
      {({ pressed }) => (
        <Text style={[{ fontFamily: fonts.bold, fontSize: small ? 14 : 15, color: colors.azure, opacity: pressed ? 0.6 : 1 }, style]}>{label}</Text>
      )}
    </Pressable>
  );
}

/* ── Section head ──────────────────────────────────────────────────────── */
export function SectionHead({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }, style]}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink }}>{title}</Text>
      {action ? <TextLink label={action} onPress={onAction} small /> : null}
    </View>
  );
}

/* ── Tabs ──────────────────────────────────────────────────────────────── */
export function Tabs<K extends string>({ items, value, onChange, style }: {
  items: { key: K; label: string }[]; value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ gap: 20 }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}>
            <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 17, color: on ? colors.ink : colors.muted }}>{it.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* ── Page title ────────────────────────────────────────────────────────── */
export function Title({ children, sub, style }: { children: React.ReactNode; sub?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={style}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 36, letterSpacing: -0.7, color: colors.ink }}>{children}</Text>
      {sub ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}

/* ── Press ─────────────────────────────────────────────────────────────────
 * A Pressable whose `style` may be a function of `pressed`, safely.
 * NativeWind's JSX interop drops function styles on a native Pressable, so a
 * row laid out that way loses flexDirection/padding on iOS and Android (the
 * web preview hid it). Press resolves the style itself: placement keys
 * (flex, size, margins, position) stay on the Pressable, everything else goes
 * on an inner View that fills it.
 */
const OUTER_KEYS = new Set(['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'height', 'minHeight', 'maxHeight', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal',
  'marginVertical', 'position', 'top', 'left', 'right', 'bottom', 'zIndex', 'aspectRatio']);
type PressStyle = StyleProp<ViewStyle> | ((s: { pressed: boolean }) => StyleProp<ViewStyle>);
export function Press({ style, children, ...rest }: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & {
  style?: PressStyle; children?: React.ReactNode | ((s: { pressed: boolean }) => React.ReactNode);
}) {
  const split = (pressed: boolean) => {
    const flat = (StyleSheet.flatten(typeof style === "function" ? style({ pressed }) : style) || {}) as Record<string, unknown>;
    const outer: Record<string, unknown> = {}; const inner: Record<string, unknown> = {};
    for (const k of Object.keys(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = flat[k];
    // minHeight alone must NOT make the inner grow: inside some parents it stretched the press to fill the screen (exam footer, r6).
    if (outer.height != null || outer.flex != null || outer.flexGrow != null) inner.flexGrow = 1;
    if (outer.minHeight != null) inner.minHeight = outer.minHeight;
    return { outer, inner };
  };
  const base = split(false).outer;
  return (
    <Pressable {...rest} style={base as ViewStyle}>
      {({ pressed }) => (
        <View style={split(pressed).inner as ViewStyle}>
          {typeof children === 'function' ? children({ pressed }) : children}
        </View>
      )}
    </Pressable>
  );
}

/* ── App-wide specs (Boards premium pass, 2026-12-27) ─────────────────────
 * Titles: tab roots 34 (LargeTitle), pushed screens 28 (PageTitle), content
 * sections 22 (SectionHead), with 32pt above a section.
 * Back: one control everywhere (BackLink). Options: one control (Segmented).
 * Fields and answers: #F2F5FA fills (colors.surface), no borders; state is a
 * tinted fill. Header icon buttons: colors.azure. */
export const SECTION_GAP = 32;

export function LargeTitle({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={style}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 34, lineHeight: 40, letterSpacing: -1, color: colors.ink }}>{children}</Text>
    </View>
  );
}

export function PageTitle({ children, sub, style }: { children: React.ReactNode; sub?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={style}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}>{children}</Text>
      {sub ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}

/** The one back control: ink-blue chevron + parent label, 17pt regular, 44pt tall. */
export function BackLink({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={[{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }, style]}>
      {({ pressed }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, opacity: pressed ? 0.5 : 1 }}>
          <AppIcon as={ChevronLeft} color={colors.azure} size="lg" style={{ marginLeft: -6 }} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.azure }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** The one option control (premium pass r4): plain text options, the chosen one
 *  in ink bold with a 2pt ink-blue underline; no track, no tile, no border. */
export function Segmented<K extends string>({ items, value, onChange, style, inline = false }: {
  items: { key: K; label: string }[]; value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle>;
  /** Sitting in a ROW beside other controls (e.g. Classement's "École ▾"): centre
   *  on the row's cross axis instead of hugging its top edge. */
  inline?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', gap: 18, alignSelf: inline ? 'center' : 'flex-start' }, style]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={8}>
            {/* The label is centred in the 32pt box; the 2pt underline is drawn
                absolutely at the bottom so it never shifts the text off the
                row's centre line. */}
            <View style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 15, lineHeight: 20, color: on ? colors.ink : colors.muted }}>{it.label}</Text>
              {on ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: colors.azure }} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── BottomAction (premium pass, Ted 2026-12-27: "buttons should be ergonomic") ──
 * The screen's main action lives at the bottom, in thumb reach, just above the
 * floating tab bar — never as a block near the top. Absolutely positioned over
 * the screen: the screen must add BOTTOM_ACTION_SPACE (+ its own tab-bar
 * padding) to its scroll content so nothing hides behind it. White bar, top
 * hairline, full-width primary, optional text action under it. */
export const BOTTOM_ACTION_HEIGHT = 76; // one 48pt button + padding
export const BOTTOM_ACTION_HEIGHT_WITH_LINK = 76; // r7: the link sits beside the button, same height

export function BottomAction({ children, tabBar = true, style }: { children: React.ReactNode; tabBar?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // r7: the white fill runs to the very bottom of the screen (behind the
  // floating tab bar), so no content shows between the bar and the tab bar.
  const under = tabBar ? tabBarSpace(insets.bottom) - FLOATING_BAR_GAP : Math.max(insets.bottom, 12);
  // r7: one row like the session footers: the text action (2nd child) on the
  // left margin, the primary (1st child) on the right half. A lone primary
  // takes the full width.
  const [primary, secondary] = React.Children.toArray(children);
  return (
    <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: under + 12, backgroundColor: colors.bg }, style]}>
      <BottomFade style={{ top: -BOTTOM_FADE }} />
      {secondary ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>{React.isValidElement(secondary) ? React.cloneElement(secondary as React.ReactElement<any>, { fullWidth: false, style: [{ paddingHorizontal: 0, alignSelf: 'flex-start' }, (secondary as any).props?.style] }) : secondary}</View>
          <View style={{ flex: 1 }}>{primary}</View>
        </View>
      ) : primary}
    </View>
  );
}

/* ══ Direction A kit (Ted, 2026-12-28) ═════════════════════════════════════
 * Data instead of sentences: quiet white surfaces, ONE tonal HeroBlock per
 * screen, Plus Jakarta 800 numbers (StatNumber) carrying the hierarchy, grey
 * Source Sans labels, 20pt single-colour Lucide line icons in ink blue,
 * hairline ValueRows with a right-aligned value, and the ActionBar at the
 * bottom (text action with icon left, rounded primary with icon right) fading
 * the content under it. API notes: scratchpad pass/kitA.md. */

type LucideIcon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;

/* ── Metadata lines (R2: one separator app-wide) ──────────────────────────
 * Every meta line ("NS IV / SMP / Lycée X", "1.1 / 12 min", "58 sujets /
 * 2010–2025") joins its parts with META_SEP. Never " · ", never " — ". */
export const META_SEP = ' / ';
/** Join the non-empty parts of a meta line with META_SEP. */
export function metaLine(...parts: Array<string | number | null | undefined | false>): string {
  return parts.filter((p) => p !== null && p !== undefined && p !== false && String(p).trim() !== '').map(String).join(META_SEP);
}

/* ── Bottom fade (R2) ──────────────────────────────────────────────────────
 * The white ramp above every bottom bar (ActionBar, BottomAction, session
 * footers), so content scrolling under a bar fades out instead of showing
 * through. Absolutely positioned: put it as the bar's first child with
 * style={{ top: -BOTTOM_FADE }}. */
export const BOTTOM_FADE = 28;
export function BottomFade({ style, height = BOTTOM_FADE }: { style?: StyleProp<ViewStyle>; height?: number }) {
  const { colors, isDark } = useTheme();
  const clear = isDark ? 'rgba(11,18,32,0)' : 'rgba(255,255,255,0)';
  return (
    <LinearGradient pointerEvents="none" colors={[clear, colors.bg]}
      style={[{ position: 'absolute', left: 0, right: 0, height }, style]} />
  );
}

/* ── IconButton (R2: 44pt minimum touch target) ──────────────────────────
 * Header / row icon actions: a 44×44 box around a 22pt ink-blue line icon.
 * `edge` pulls the box out so the glyph lines up with the 20pt gutter. */
export function IconButton({ icon: Icon, onPress, accessibilityLabel, color, size = 'md', edge, disabled, style }: {
  icon: LucideIcon; onPress?: () => void; accessibilityLabel: string; color?: string;
  /** Token (or legacy points, snapped to the nearest token). Default md, the pack's 20pt. */
  size?: IconSize;
  edge?: 'left' | 'right'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const token = typeof size === 'number' ? snapIconSize(size) : size;
  const pull = (ICON_BUTTON.hit - iconPx(token)) / 2;
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={disabled ? { disabled: true } : undefined}
      style={({ pressed }) => [{ width: ICON_BUTTON.hit, height: ICON_BUTTON.hit, alignItems: 'center', justifyContent: 'center', opacity: disabled ? ICON_BUTTON.disabledOpacity : pressed ? ICON_BUTTON.pressedOpacity : 1 },
        edge === 'right' ? { marginRight: -pull } : edge === 'left' ? { marginLeft: -pull } : null, style]}>
      <AppIcon as={Icon} color={color ?? colors.azure} size={token} />
    </Press>
  );
}

/** Chevron / quiet-glyph grey of the A mockups. */
/** The quiet chevron grey (ValueRow, PlanHero). */
export function quietGrey(dark: boolean) { return dark ? '#4A5A75' : '#B3BDCC'; }
/** Bar tracks: on white (hairline) and on the tonal hero block. */
function trackOn(dark: boolean, onSurface?: boolean) {
  if (onSurface) return dark ? '#24324A' : '#D5DEEB';
  return dark ? '#1F2A3F' : '#E4E9F1';
}

/** The one tonal block per screen: #F2F5FA, radius 20, 18pt padding. */
export function HeroBlock({ children, style, onPress, accessibilityLabel, padded = true }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string;
  /** false for blocks that start with an edge-to-edge image (continue lesson). */
  padded?: boolean;
}) {
  const { colors } = useTheme();
  const base: ViewStyle = { backgroundColor: colors.surface, borderRadius: radiusA.hero, overflow: 'hidden', padding: padded ? 18 : 0 };
  // A status block (no onPress) still reads as one element to VoiceOver.
  if (!onPress) return <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={[base, style]}>{children}</View>;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, style, pressed ? { opacity: 0.85 } : null]}>
      {children}
    </Press>
  );
}

/** A number that carries hierarchy: Plus Jakarta 800, tabular, tight tracking.
 *  `unit` is set smaller and bolder-light after it ("%", "e", " j"). */
export function StatNumber({ value, unit, size = 22, color, unitSize, style, accessibilityLabel }: {
  value: string | number; unit?: string; size?: 15 | 17 | 20 | 22 | 28 | 34 | 44; color?: string;
  unitSize?: 13 | 15 | 17 | 20 | 22; style?: StyleProp<TextStyle>; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const c = color ?? colors.ink;
  const u = unitSize ?? (size >= 34 ? 22 : size >= 22 ? 15 : 13);
  return (
    <Text accessibilityLabel={accessibilityLabel} style={[{ fontFamily: fonts.numeral, fontSize: size, lineHeight: Math.round(size * (size >= 34 ? 1.05 : 1.2)), letterSpacing: -0.02 * size, color: c, fontVariant: ['tabular-nums'] }, style]}>
      {value}
      {unit ? <Text style={{ fontFamily: fonts.heading, fontSize: u, letterSpacing: 0 }}>{normalizePercentUnit(unit)}</Text> : null}
    </Text>
  );
}

/** Grey label under/over a number ("avant l'examen", "XP"). 13 or 15. */
export function Label({ children, size = 13, style, tone = 'muted' }: { children: React.ReactNode; size?: 13 | 15; style?: StyleProp<TextStyle>; tone?: 'muted' | 'accent' }) {
  const { colors } = useTheme();
  return <Text style={[{ fontFamily: fonts.regular, fontSize: size, lineHeight: size === 13 ? 18 : 20, color: tone === 'accent' ? colors.azure : colors.muted }, style]}>{children}</Text>;
}

const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));

/** 3pt progress line under a row title or a % value. value = 0–100. */
export function MiniBar({ value, width, style, onSurface, color }: { value: number; width?: number; style?: StyleProp<ViewStyle>; onSurface?: boolean; color?: string }) {
  const { colors, isDark } = useTheme();
  return (
    <View style={[{ height: 3, borderRadius: 2, backgroundColor: trackOn(isDark, onSurface), overflow: 'hidden' }, width != null ? { width } : null, style]}>
      <View style={{ height: 3, width: `${clampPct(value)}%`, backgroundColor: color ?? colors.azure, borderRadius: 2 }} />
    </View>
  );
}

/** 8pt meter with an optional target marker and optional 0 / target / 100
 *  scale ("Objectif 80"). value/target = 0–100. Defaults to the hero-block track. */
export function Meter({ value, target, targetLabel, scale = false, height = 8, onSurface = true, style, color }: {
  value: number; target?: number; targetLabel?: string; scale?: boolean; height?: number; onSurface?: boolean; style?: StyleProp<ViewStyle>;
  /** Fill colour: a subject's quiet accent on per-subject meters (theme/subjectAccent). */
  color?: string;
}) {
  const { colors, isDark } = useTheme();
  const t = target != null ? clampPct(target) : null;
  return (
    <View style={style}>
      <View style={{ height, borderRadius: height / 2, backgroundColor: trackOn(isDark, onSurface) }}>
        <View style={{ height, width: `${clampPct(value)}%`, borderRadius: height / 2, backgroundColor: color ?? colors.azure }} />
        {t != null ? <View style={{ position: 'absolute', left: `${t}%`, top: -4, width: 2, height: height + 8, marginLeft: -1, borderRadius: 1, backgroundColor: colors.ink }} /> : null}
      </View>
      {scale || (t != null && targetLabel) ? (
        <View style={{ height: 18, marginTop: 8 }}>
          {scale && !(t != null && targetLabel && t <= 22) ? <Text style={{ position: 'absolute', left: 0, fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>0</Text> : null}
          {t != null && targetLabel ? (
            // Near an edge the label anchors to that edge (and replaces the 0/100 there).
            t >= 78 ? (
              <Text numberOfLines={1} style={{ position: 'absolute', right: 0, fontFamily: fonts.medium, fontSize: 13, color: colors.azure }}>{targetLabel}</Text>
            ) : t <= 22 ? (
              <Text numberOfLines={1} style={{ position: 'absolute', left: 0, fontFamily: fonts.medium, fontSize: 13, color: colors.azure }}>{targetLabel}</Text>
            ) : (
              <View style={{ position: 'absolute', left: `${t}%`, width: 0, alignItems: 'center' }}>
                <Text numberOfLines={1} style={{ width: 120, textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, color: colors.azure }}>{targetLabel}</Text>
              </View>
            )
          ) : null}
          {scale && !(t != null && targetLabel && t >= 78) ? <Text style={{ position: 'absolute', right: 0, fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>100</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Ring progress (value 0–100) with a centred label ("64%"). */
export function ProgressRing({ value, size = 44, stroke = 3, label, onSurface = true, onDark = false }: { value: number; size?: number; stroke?: number; label?: string; onSurface?: boolean;
  /** White ring + label over an image scrim. */
  onDark?: boolean }) {
  const { colors: themeColors, isDark } = useTheme();
  const colors = onDark ? { ...themeColors, azure: '#FFFFFF' } : themeColors;
  const r = (size - stroke - 1) / 2;
  const c = 2 * Math.PI * r;
  const p = clampPct(value) / 100;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={onDark ? 'rgba(255,255,255,0.3)' : onSurface ? (isDark ? '#24324A' : '#DCE4F0') : trackOn(isDark)} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.azure} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </Svg>
      {label ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 13, color: colors.azure, fontVariant: ['tabular-nums'] }}>{label}</Text>
        </View>
      ) : null}
    </View>
  );
}

export type StreakDay = 'done' | 'off' | 'today' | 'todayDone';
/** Week dots, Monday first: filled = active day, dashed ring = today still open.
 *  R20: done = success green everywhere (successInk keeps 3:1, WCAG 1.4.11);
 *  ink blue only marks today, still open. */
/* P4-R3: not colour alone. Done = the filled disc WITH a check; today = the
 * dashed ring and an ink 13/600 letter; other days = a hollow muted ring. Each
 * day is spoken ("lundi, fait"). */
const DAY_NAMES_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAY_NAMES_HT = ['lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi', 'dimanch'];
export function StreakDots({ days, labels, style }: { days: StreakDay[]; labels?: string[]; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const ht = useStore((s) => s.language) === 'ht';
  const L = labels ?? ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const names = ht ? DAY_NAMES_HT : DAY_NAMES_FR;
  const doneWord = ht ? 'fèt' : 'fait';
  const todayWord = ht ? 'jodi a' : 'aujourd’hui';
  return (
    <View style={[{ flexDirection: 'row', gap: 14 }, style]} accessibilityRole="summary"
      accessibilityLabel={`${days.filter((d) => d === 'done' || d === 'todayDone').length}/7`}>
      {days.slice(0, 7).map((d, i) => {
        const filled = d === 'done' || d === 'todayDone';
        const today = d === 'today' || d === 'todayDone';
        return (
          <View key={i} style={{ alignItems: 'center', gap: 5 }} accessible
            accessibilityLabel={[names[i], today ? todayWord : null, filled ? doneWord : null].filter(Boolean).join(', ')}>
            <View style={{
              width: 14, height: 14, borderRadius: 7, borderWidth: 1.5,
              borderStyle: d === 'today' ? 'dashed' : 'solid',
              borderColor: filled ? colors.successInk : today ? colors.azure : colors.border,
              backgroundColor: filled ? colors.successInk : 'transparent',
              alignItems: 'center', justifyContent: 'center',
            }}>
              {filled ? (
                <Svg width={9} height={9} viewBox="0 0 12 12">
                  <Path d="M2.5 6.3l2.3 2.2 4.7-5" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </Svg>
              ) : null}
            </View>
            <Text style={{ fontFamily: today ? fonts.medium : fonts.regular, fontSize: 13, color: today ? colors.ink : colors.muted }}>{L[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Icon + bold number pair for headers ("🔥 5", "🏆 4e") — Lucide line icon, ink blue. */
export function IconStat({ icon: Icon, value, unit, accessibilityLabel, onPress }: { icon: LucideIcon; value: string | number; unit?: string; accessibilityLabel?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <AppIcon as={Icon} color={colors.azure} size="md" />
      <StatNumber value={value} unit={unit} size={22} color={colors.azure} />
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={accessibilityLabel}>{body}</View>;
  return <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>{body}</Press>;
}

/** Section title of the A screens: 20pt heading, optional grey meta or ink action on the right. */
export function SectionTitle({ title, meta, action, onAction, style }: { title: string; meta?: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 28, marginBottom: 4 }, style]}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
      {action ? <TextLink label={action} onPress={onAction} /> : meta ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{meta}</Text> : null}
    </View>
  );
}

/** Hairline row: 20pt ink icon, 17pt title, grey 15pt sub, right value, chevron.
 *  `value` strings render as a bold tabular number; `valueTone="accent"` makes
 *  it ink blue (+50 XP). `below` sits under the title (e.g. a MiniBar). */
export function ValueRow({
  icon: Icon, iconNode, title, subtitle, value, valueSuffix, valueTone = 'ink', valueBelow, below, chevron, onPress, accessibilityLabel, style, last,
}: {
  icon?: LucideIcon; iconNode?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode;
  value?: React.ReactNode; valueSuffix?: string; valueTone?: 'ink' | 'accent'; valueBelow?: React.ReactNode;
  below?: React.ReactNode; chevron?: boolean; onPress?: () => void; accessibilityLabel?: string; style?: StyleProp<ViewStyle>;
  /** drop the bottom hairline (last row before a section break). */
  last?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const inner = (pressed: boolean) => (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 56, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }, style]}>
      {iconNode ?? (Icon ? <AppIcon as={Icon} color={colors.azure} size="md" /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string'
          ? <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{title}</Text>
          : title}
        {subtitle ? (typeof subtitle === 'string'
          ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 1 }}>{subtitle}</Text>
          : subtitle) : null}
        {below ? <View style={{ marginTop: 8 }}>{below}</View> : null}
      </View>
      {value != null && value !== '' ? (
        <View style={{ alignItems: 'flex-end' }}>
          {typeof value === 'string' || typeof value === 'number' ? (
            <Text style={{ fontFamily: fonts.heading, fontSize: valueTone === 'accent' ? 15 : 17, color: valueTone === 'accent' ? colors.azure : colors.ink, fontVariant: ['tabular-nums'] }}>
              {value}
              {valueSuffix ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{normalizePercentUnit(valueSuffix)}</Text> : null}
            </Text>
          ) : value}
          {valueBelow}
        </View>
      ) : null}
      {chevron ?? !!onPress ? <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" /> : null}
    </View>
  );
  if (!onPress) return inner(false);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => inner(pressed)}
    </Pressable>
  );
}

/* ── ActionBar: the A bottom bar ──────────────────────────────────────────
 * Text action with icon on the left, rounded ink primary with icon on the
 * right, floating just above the tab bar over a white fade (no hairline, no
 * white slab). Screens pad their scroll content with actionBarSpace(insets). */
export const ACTION_BAR_HEIGHT = 52;
/** Scroll padding a screen needs so its last row clears the ActionBar (+ tab bar). */
export function actionBarSpace(insetBottom: number, tabBar = true): number {
  return (tabBar ? tabBarSpace(insetBottom) : Math.max(insetBottom, 12)) + ACTION_BAR_HEIGHT + 28;
}

export type ActionSpec = { label: string; icon?: LucideIcon; onPress?: () => void; disabled?: boolean; loading?: boolean; accessibilityLabel?: string };

export function ActionBar({ primary, secondary, tabBar = true, style, fade = BOTTOM_FADE }: {
  primary?: ActionSpec; secondary?: ActionSpec; tabBar?: boolean; style?: StyleProp<ViewStyle>;
  /** height of the fade ramp above the bar (default BOTTOM_FADE). */
  fade?: number;
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tabBar ? tabBarSpace(insets.bottom) + 4 : Math.max(insets.bottom, 12) + 8;
  const bg = colors.bg;
  const clear = isDark ? 'rgba(11,18,32,0)' : 'rgba(255,255,255,0)';
  const P = primary?.icon; const S = secondary?.icon;
  const pDisabled = !!primary?.disabled || !!primary?.loading;
  return (
    <View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, style]}>
      {/* R2: solid white from 12pt above the button down to the screen edge,
          and a BOTTOM_FADE ramp above that, so scrolled rows never ghost
          through behind the button (f1s / auth-review). */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bottom + ACTION_BAR_HEIGHT + 12, backgroundColor: bg }} />
      <LinearGradient pointerEvents="none" colors={[clear, bg]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: bottom + ACTION_BAR_HEIGHT + 12 - 1, height: fade + 1 }} />
      {/* R16: the secondary is compact and always whole (flexShrink 0); the
          primary takes the rest (minWidth 0, one line) with 16pt sides beside
          a secondary, so "Connexion" + "Mesurer mon niveau" fit a 402pt phone. */}
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: secondary ? 'space-between' : 'flex-end', gap: 12, paddingHorizontal: 20, marginBottom: bottom }}>
        {secondary ? (
          <Press onPress={secondary.disabled ? undefined : secondary.onPress} accessibilityRole="button" accessibilityLabel={secondary.accessibilityLabel ?? secondary.label}
            hitSlop={10} style={({ pressed }) => ({ flexShrink: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: secondary.disabled ? 0.4 : pressed ? 0.55 : 1 })}>
            {S ? <AppIcon as={S} color={colors.azure} size="md" /> : null}
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.azure, letterSpacing: -0.2 }}>{secondary.label}</Text>
          </Press>
        ) : null}
        {primary ? (
          <Press onPress={pDisabled ? undefined : primary.onPress} accessibilityRole="button" accessibilityLabel={primary.accessibilityLabel ?? primary.label}
            accessibilityState={{ disabled: pDisabled, busy: !!primary.loading }}
            style={({ pressed }) => ({ flex: secondary ? undefined : 1, flexShrink: 1, minWidth: 0, height: ACTION_BAR_HEIGHT, borderRadius: radiusA.button, paddingHorizontal: secondary ? 16 : 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: primary.disabled ? colors.surfaceAlt : colors.azureFill, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            {P ? <AppIcon as={P} color={primary.disabled ? colors.muted : '#FFFFFF'} size="md" /> : null}
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 17, color: primary.disabled ? colors.muted : '#FFFFFF', letterSpacing: -0.2 }}>{primary.label}</Text>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

/** Guest sign-in bar (Home + Profil only). ONE full-width primary, "Se
 *  connecter" (Ted, 2026-12-28: two actions looked weird). It opens the auth
 *  sheet, which offers both sign-in and account creation. */
export function GuestBar({ onPress, tabBar = true }: { onPress?: () => void; tabBar?: boolean }) {
  const language = useStore((s) => s.language);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const open = () => { setActiveTab('signin'); toggleAuthModal(); };
  return (
    <ActionBar
      tabBar={tabBar}
      primary={{ label: t('Se connecter', 'Konekte'), icon: LogIn, onPress: onPress ?? open }}
    />
  );
}

/** Quiet "today" tile (A, Ted 2026-12-28: no hairline rows on Home): tonal
 *  #F2F5FA block, radius 16, padding 14, ink line icon top-left, the value in
 *  ink top-right, title + grey meta at the bottom. Tap anywhere; no chevron.
 *  Lay several out with <TileStrip>. */
export function Tile({ icon: Icon, title, meta, value, onPress, accessibilityLabel, width, style, extra }: {
  icon?: LucideIcon; title: string; meta?: string | null; value?: string | null; onPress?: () => void;
  accessibilityLabel?: string; width?: number; style?: StyleProp<ViewStyle>;
  /** a small text action under the meta (e.g. "Ignorer"). */
  extra?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        {Icon ? <AppIcon as={Icon} color={colors.azure} size="lg" /> : <View />}
        {value ? <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.azure, fontVariant: ['tabular-nums'] }}>{value}</Text> : null}
      </View>
      <View style={{ marginTop: 18 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{title}</Text>
        {meta ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>{meta}</Text> : null}
        {extra}
      </View>
    </>
  );
  const base: ViewStyle = { width, minHeight: 116, backgroundColor: colors.surface, borderRadius: CORNER, padding: 14, justifyContent: 'space-between' };
  if (!onPress) return <View style={[base, style]} accessible accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => [base, style, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Press>
  );
}

/** Width of a Tile so two sit side by side inside a 20pt gutter with a 12pt gap. */
export function useTileWidth(gutter = 20, gap = 12): number {
  const { width } = useWindowDimensions();
  return Math.floor((Math.min(width, 720) - gutter * 2 - gap) / 2);
}

/** Horizontal strip of Tiles that bleeds to the screen edge (2 visible, more scroll). */
export function TileStrip({ children, gutter = 20 }: { children: React.ReactNode; gutter?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: 12 }}>
      {children}
    </ScrollView>
  );
}
