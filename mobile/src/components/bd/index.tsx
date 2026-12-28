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
import { View, Text, Image, Pressable, StyleProp, ViewStyle, TextStyle, ScrollView, StyleSheet } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace, FLOATING_BAR_GAP } from '../../navigation/tabBarSpace';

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
    <View style={[{ aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: '#fff' }, style]}>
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
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel || label} hitSlop={10}>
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
            style={{ paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}>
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
          <ChevronLeft color={colors.azure} size={24} strokeWidth={2} style={{ marginLeft: -6 }} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.azure }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** The one option control (premium pass r4): plain text options, the chosen one
 *  in ink bold with a 2pt ink-blue underline; no track, no tile, no border. */
export function Segmented<K extends string>({ items, value, onChange, style }: {
  items: { key: K; label: string }[]; value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', gap: 18, alignSelf: 'flex-start' }, style]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={8}>
            <View style={{ minHeight: 32, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent' }}>
              <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 15, color: on ? colors.ink : colors.muted }}>{it.label}</Text>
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
    <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: under + 12, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, style]}>
      {secondary ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>{React.isValidElement(secondary) ? React.cloneElement(secondary as React.ReactElement<any>, { fullWidth: false, style: [{ paddingHorizontal: 0, alignSelf: 'flex-start' }, (secondary as any).props?.style] }) : secondary}</View>
          <View style={{ flex: 1 }}>{primary}</View>
        </View>
      ) : primary}
    </View>
  );
}
