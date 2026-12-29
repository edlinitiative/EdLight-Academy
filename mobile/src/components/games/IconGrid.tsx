/**
 * The games' icon grid (Direction A): 64pt app-icon tiles, three per row, the
 * name under each (2 lines max) and one optional short line. Shared by Jeux
 * (games, Quiz à thème, Défis) and the Trivia / Défier un ami theme picker,
 * so the two can never drift.
 */
import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import PressableScale from '../ui/PressableScale';
import { GameArt } from './gameArt';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts } from '../../theme/theme';

export const ICON_SIZE = 64;
export const GRID_COLS = 3;

export function IconGrid({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View testID={testID} style={[{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 24, marginTop: 16 }, style]}>
      {children}
    </View>
  );
}

/**
 * `align="left"` (Arène shelves, R2): the tile and its text start at the
 * cell's left edge like the rest of the app, and the name sits in a fixed
 * two-line block (15 semibold) so every cell in a row is the same height.
 */
export function IconTile({ tid, art, name, line, lineTone = 'muted', a11y, onPress, align = 'center' }: {
  tid: string; art: string; name: string; line?: string; lineTone?: 'muted' | 'accent'; a11y: string; onPress: () => void; align?: 'center' | 'left';
}) {
  const left = align === 'left';
  const textAlign = left ? 'left' : 'center';
  return (
    <PressableScale testID={tid} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} pressedScale={0.94} style={{ width: `${100 / GRID_COLS}%`, alignItems: left ? 'flex-start' : 'center', paddingRight: left ? 12 : 0 }}>
      <GameArt gameId={art} size={ICON_SIZE} />
      {/* Left shelves: name + line in one block tall enough for a 2-line name, so rows keep one height. */}
      <View style={left ? { minHeight: 64, alignSelf: 'stretch' } : { alignItems: 'center' }}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ marginTop: 8, paddingHorizontal: left ? 0 : 4, fontFamily: left ? fonts.medium : fonts.heading, fontSize: 15, lineHeight: 19, letterSpacing: left ? 0 : -0.2, color: C.ink, textAlign }}>{name}</Text>
        {line ? (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: lineTone === 'accent' ? fonts.medium : fonts.regular, fontSize: 13, lineHeight: 18, color: lineTone === 'accent' ? C.signal : C.muted, fontVariant: ['tabular-nums'], textAlign }}>{line}</Text>
        ) : null}
      </View>
    </PressableScale>
  );
}
