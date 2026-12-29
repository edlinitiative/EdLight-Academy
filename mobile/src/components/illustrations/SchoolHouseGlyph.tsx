/**
 * Mon école tab glyph: the school-house of the illustration set (`school`:
 * a pitched roof with its flag, an arched door) redrawn as a line icon in the
 * tab bar's family: Lucide's 24-unit grid, round caps and joins, no fill,
 * same props as a lucide-react-native icon (color / size / strokeWidth), so it
 * drops into TabIcon beside them (focused 2, idle 1.75).
 *
 * iOS native tabs take an SF Symbol instead: the closest match is
 * 'house.lodge' (house with a flag on the roof; iOS 16+), 'house.lodge.fill'
 * when selected. Fallback: 'building.columns' reads as a bank, avoid it;
 * 'graduationcap' is Préfac's meaning, avoid it too.
 */
import React from 'react';
import Svg, { Path } from 'react-native-svg';

export type SchoolHouseGlyphProps = {
  color?: string;
  size?: number;
  strokeWidth?: number;
  testID?: string;
};

export default function SchoolHouseGlyph({ color = '#000', size = 24, strokeWidth = 2, testID }: SchoolHouseGlyphProps) {
  return (
    <Svg
      testID={testID ?? 'school-house-glyph'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Flag on the ridge. */}
      <Path d="M12 7V2.5h4.5l-1.25 1.5 1.25 1.5H12" />
      {/* Roof, with eaves. */}
      <Path d="M2.5 12.5 12 7l9.5 5.5" />
      {/* Walls down to the ground line. */}
      <Path d="M5 11v10h14V11" />
      {/* Arched door. */}
      <Path d="M10 21v-3.5a2 2 0 0 1 4 0V21" />
      {/* Ground line. */}
      <Path d="M3 21h18" />
    </Svg>
  );
}
