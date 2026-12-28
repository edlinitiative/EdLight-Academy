/**
 * A practice run as thin segments, one per question (Entraînement du jour,
 * diagnostic, "3 de plus", mistakes): green = right (R20: done = green
 * everywhere, successInk for 3:1), red = wrong (full `danger`, 3.57:1 on
 * the canvas; R22 dropped the 0.55 opacity that put it under 3:1),
 * grey = not checked yet, and the open question a slightly darker grey.
 * Practice sets pass the planned list (teachLoop plannedTrack): N segments.
 * Replaces the numbered tab rail on short practice sets; the timed exam keeps
 * its rail. Shared by the take screen and the session result.
 */
import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme/theme';

import type { TrackMark } from '../../utils/sessionSummary';
export { markOfStatus } from '../../utils/sessionSummary';
export type { TrackMark };

export default function SessionTrack({ marks, current, style, label }: {
  marks: TrackMark[];
  /** The open question (take screen); omitted on the result. */
  current?: number;
  style?: any;
  /** Spoken summary ("Question 3 sur 10"). */
  label?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={[{ flexDirection: 'row', gap: 3 }, style]}
    >
      {marks.map((m, i) => {
        const open = i === current;
        const bg = m === 'c' ? colors.successInk
          : m === 'w' ? colors.danger
          : open ? colors.faint
          : colors.surfaceAlt;
        // The open grey only slightly darker than the rest.
        const opacity = !m && open ? 0.45 : 1;
        return <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: bg, opacity }} />;
      })}
    </View>
  );
}
