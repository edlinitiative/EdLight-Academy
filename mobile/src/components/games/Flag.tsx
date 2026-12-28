import React, { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { flagSvgFor, isoFromFlagEmoji } from '../../data/flags';
import { CORNER } from '../../theme/theme';

/**
 * A real flag (bundled SVG, 3:2, radius 8, a hairline edge so white flags stay
 * visible) in place of a flag emoji. Takes the emoji or an ISO code; renders
 * nothing when we have no artwork for it — never the emoji.
 */
export const Flag = memo(function Flag({ emoji, code, width = 180, accessibilityLabel, style }: {
  emoji?: string | null; code?: string | null; width?: number; accessibilityLabel?: string; style?: StyleProp<ViewStyle>;
}) {
  const xml = flagSvgFor(code ?? isoFromFlagEmoji(emoji));
  if (!xml) return null;
  const height = Math.round((width * 2) / 3);
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[{ width, height, borderRadius: CORNER, borderCurve: 'continuous', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(14,26,51,0.08)' }, style]}
    >
      <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
    </View>
  );
});

export default Flag;
