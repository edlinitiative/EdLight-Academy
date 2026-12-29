/**
 * Boards (2026-12-27): these pieces now draw the website's light system: the
 * row is a hairline row (no box), the section head is the Boards head, the
 * round icon button is a quiet square-cornered control. The names stay so the
 * Jeux screens keep compiling. Colours read `arenaBoard`, which follows the
 * app theme.
 *
 * The Jeux tab's night kit — the small pieces every Jeux screen (hub segments,
 * trivia, duels, arcade games, results) is built from, on the Arène's night
 * (theme/arenaTheme.ts). Same world in light and dark OS mode.
 *
 * Rules carried here so screens cannot drift (DIRECTION §0, §8–9):
 *  - opaque tonal surfaces only (#13243F card, #1C3254 raised) — no borders,
 *    rings, hairlines, glass, glow or gradient;
 *  - ONE coral primary per screen (ArenaButton), marine label;
 *  - gold only for an EARNED result (a score, XP just won, a record);
 *  - sentence case, 14pt floor, no emoji.
 */

import React from 'react';
import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { ChevronRight, X } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts } from '../../theme/theme';
import { CORNER } from '../../theme/theme';
import Icon from '../ui/Icon';

export { C as night };

/** "1240" → "1 240" (French thin grouping, never a comma). */
export function groupDigits(n: number | string): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Night type ramp additions (arenaType covers body/status/num). */
export const nightType: Record<'page' | 'section' | 'cardTitle' | 'feature' | 'meta' | 'big', TextStyle> = {
  page: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35 }, // pushed-screen title (sweep: was 28)
  section: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, letterSpacing: -0.4 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  feature: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 }, // sweep: was 20
  meta: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 18 },
  big: { fontFamily: fonts.heading, fontSize: 34, lineHeight: 40, letterSpacing: -0.8, fontVariant: ['tabular-nums'] }, // the one hero number (sweep: was 44)
};

/** Header total (XP, série): icon + figure, set in the text, never a capsule. */
export function StatChip({ icon, label, accessibilityLabel }: { icon: React.ReactNode; label: string; accessibilityLabel?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32 }}
    >
      {icon}
      <Text style={[arenaType.name, { color: C.ink }]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

/**
 * A status ("En direct", a category): a word in its colour, with an optional
 * icon. It was a capsule; Ted's rule is no pills anywhere (Nov 2026).
 */
export function NightPill({
  label, tone = 'plain', icon, style,
}: { label: string; tone?: 'plain' | 'coral' | 'gold' | 'success' | 'deep'; icon?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const fg = tone === 'coral' ? C.coral : tone === 'gold' ? C.gold : tone === 'success' ? C.success : tone === 'plain' || tone === 'deep' ? C.inkSoft ?? C.ink : C.ink;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }, style]}>
      {icon}
      <Text style={[arenaType.status, { fontFamily: fonts.bold, color: fg }]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

/** Section title with an optional right-hand meta ("6 disponibles"). */
export function NightSection({ title, meta, style }: { title: string; meta?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, rowGap: 2, marginTop: 28, marginBottom: 10 }, style]}>
      <Text accessibilityRole="header" style={[nightType.section, { color: C.ink, flexShrink: 1 }]}>{title}</Text>
      {meta ? <Text style={[nightType.meta, { color: C.faint, fontVariant: ['tabular-nums'] }]}>{meta}</Text> : null}
    </View>
  );
}

/** A tappable row card: leading slot, title, meta, chevron. */
export function NightRow({
  leading, title, meta, trailing, onPress, accessibilityLabel, style, tone = 'plain',
}: {
  leading?: React.ReactNode;
  title: string;
  meta?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  tone?: 'plain' | 'raised';
}) {
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={[nightType.cardTitle, { color: C.ink }]}>{title}</Text>
        {meta ? <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: C.faint }}>{meta}</Text> : null}
      </View>
      {trailing}
      {onPress ? <Icon as={ChevronRight} color={C.faint} size="md" /> : null}
    </>
  );
  // A hairline row of a sheet (Boards), never a box. `raised` (a fresh item)
  // gets the one fill.
  const rowStyle: StyleProp<ViewStyle> = [{
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64,
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.hairline,
    backgroundColor: tone === 'raised' ? C.surface : 'transparent',
    paddingHorizontal: tone === 'raised' ? 12 : 0,
  }, style];
  if (!onPress) return <View style={rowStyle}>{body}</View>;
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, meta].filter(Boolean).join('. ')}
      style={rowStyle}
    >
      {body}
    </PressableScale>
  );
}

/** 44px round close / back control on the night. */
export function NightIconButton({
  onPress, label, icon,
}: { onPress: () => void; label: string; icon?: React.ReactNode }) {
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.92}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={{ width: 44, height: 44, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}
    >
      {icon ?? <Icon as={X} color={C.ink} size="md" />}
    </PressableScale>
  );
}

/** A quiet text link (underlined), for the tertiary action on a screen. */
export function NightLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.97}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={8}
      style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: C.signal }}>{label}</Text>
    </PressableScale>
  );
}
