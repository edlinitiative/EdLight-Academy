/**
 * Shared frame for every illustration: a 64-unit square canvas, the soft halo
 * disc, and the decorative accessibility flags (the row or tile that holds an
 * illustration carries the label, so screen readers skip the drawing).
 *
 * Drawing language (keep new motifs to it):
 *  - flat geometric shapes, 2-3 tones of ONE accent plus paper; no gradients
 *  - outlines at most 2 units (3pt in a 96pt tile), round joins and caps
 *  - no faces, no text or letters, no stars or sparkles
 *  - the subject sits inside a 44-unit box centred on (32, 32)
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { ColorScheme } from '../../theme/theme';
import { useIllustrationPalette, type IllustrationPalette, type IllustrationTone } from './palette';

export type IllustrationProps = {
  /** Rendered width and height in points. Default 64. */
  size?: number;
  /** Accent to draw in; each motif has its own default. */
  tone?: IllustrationTone;
  /** Force a scheme instead of following the app theme. */
  scheme?: ColorScheme;
  /** Draw the soft disc behind the subject. Default true. */
  halo?: boolean;
  testID?: string;
};

export type IllustrationComponent = React.FC<IllustrationProps> & {
  illustrationName: string;
  defaultTone: IllustrationTone;
};

/** Stroke presets, in canvas units. */
export const STROKE = { strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function defineIllustration(
  name: string,
  defaultTone: IllustrationTone,
  draw: (p: IllustrationPalette) => React.ReactNode,
): IllustrationComponent {
  const C = ({ size = 64, tone, scheme, halo = true, testID }: IllustrationProps) => {
    const p = useIllustrationPalette(tone ?? defaultTone, scheme);
    return (
      <View
        testID={testID ?? `illustration-${name}`}
        style={{ width: size, height: size }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {halo ? <Circle cx={32} cy={32} r={24} fill={p.halo} /> : null}
          {draw(p)}
        </Svg>
      </View>
    );
  };
  C.displayName = `Illustration(${name})`;
  const out = C as IllustrationComponent;
  out.illustrationName = name;
  out.defaultTone = defaultTone;
  return out;
}
