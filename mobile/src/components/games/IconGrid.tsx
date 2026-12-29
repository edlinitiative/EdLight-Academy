/**
 * The games' icon grid (Direction A): 64pt app-icon tiles, three per row, the
 * name under each (2 lines max) and one optional short line. Shared by Jeux
 * (games, Quiz à thème, Défis) and the Trivia / Défier un ami theme picker,
 * so the two can never drift.
 */
import React from 'react';
import { Text, View, ScrollView, type StyleProp, type ViewStyle, type DimensionValue } from 'react-native';
import PressableScale from '../ui/PressableScale';
import { GameArt } from './gameArt';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts } from '../../theme/theme';

export const ICON_SIZE = 64;
export const GRID_COLS = 3;

export function IconGrid({ children, style, testID, compact }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string; compact?: boolean }) {
  // compact (Arène, R3): one-line names, 16pt between rows → a 128pt row pitch.
  return (
    <View testID={testID} style={[{ flexDirection: 'row', flexWrap: 'wrap', rowGap: compact ? 16 : 24, marginTop: 16 }, style]}>
      {children}
    </View>
  );
}

/** Width of one tile in an IconRail (64pt art + room for a one-line name). */
export const RAIL_TILE_W = 104;

/**
 * A horizontal shelf of IconTiles (Arène theme shelves, R3): 64pt tiles, 12pt
 * apart, bleeding to the screen edges (`bleed` = the page's side margin).
 */
export function IconRail({ children, bleed = 20, testID, style }: { children: React.ReactNode; bleed?: number; testID?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} testID={testID}
      style={[{ marginHorizontal: -bleed, marginTop: 12 }, style]}
      contentContainerStyle={{ paddingHorizontal: bleed, gap: 12 }}>
      {children}
    </ScrollView>
  );
}

/**
 * `align="left"` (Arène shelves, R2): the tile and its text start at the
 * cell's left edge like the rest of the app, and the name sits in a fixed
 * two-line block (15 semibold) so every cell in a row is the same height.
 */
export function IconTile({ tid, art, name, line, lineTone = 'muted', a11y, onPress, align = 'center', width }: {
  tid: string; art: string; name: string; line?: string; lineTone?: 'muted' | 'accent'; a11y: string; onPress: () => void; align?: 'center' | 'left';
  /** A fixed width (IconRail); default = one grid column. */
  width?: DimensionValue;
}) {
  const left = align === 'left';
  // In a rail the name wraps to two lines (a fixed block) instead of shrinking.
  const rail = width != null;
  const textAlign = left ? 'left' : 'center';
  return (
    <PressableScale testID={tid} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} pressedScale={0.94} style={{ width: width ?? `${100 / GRID_COLS}%`, alignItems: left ? 'flex-start' : 'center', paddingRight: left && width == null ? 12 : 0 }}>
      <GameArt gameId={art} size={ICON_SIZE} />
      {/* Left (Arène, R3): a one-line name and one meta line, so every row is 64 + 8 + 2 lines. */}
      <View style={left ? { alignSelf: 'stretch' } : { alignItems: 'center' }}>
        <Text numberOfLines={rail || !left ? 2 : 1} adjustsFontSizeToFit={left && !rail} minimumFontScale={0.85} maxFontSizeMultiplier={1.3} style={{ marginTop: 8, minHeight: rail ? 38 : undefined, paddingHorizontal: left ? 0 : 4, fontFamily: left ? fonts.medium : fonts.heading, fontSize: 15, lineHeight: 19, letterSpacing: left ? 0 : -0.2, color: C.ink, textAlign }}>{name}</Text>
        {line ? (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: lineTone === 'accent' ? fonts.medium : fonts.regular, fontSize: 13, lineHeight: 18, color: lineTone === 'accent' ? C.signal : C.muted, fontVariant: ['tabular-nums'], textAlign }}>{line}</Text>
        ) : null}
      </View>
    </PressableScale>
  );
}
