/**
 * An illustration on its pastel tile: the one way screens should show the art.
 *
 * Five sizes only (house rule: nothing taller than ~100pt):
 *   40  compact row tile (dense lists)
 *   44  the pack's list-row art (.mini): text starts at x = 72
 *   48  row leading tile (lists, empty-state rows, section headers)
 *   64  app-icon tile (Arène modes, Mon Bac rail, Cours subject grid)
 *   96  the single larger moment on a screen (empty state, Mon école header)
 * Corner = theme `radius.tile` (10). Flat: no border, no shadow.
 */
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, type ColorScheme } from '../../theme/theme';
import { subjectAccentKey } from '../../theme/subjectAccent';
import { ILLUSTRATIONS, type IllustrationName } from './registry';
import { subjectArtFor } from './subjectIllustration';
import { useIllustrationPalette, type IllustrationTone } from './palette';

export const TILE_SIZES = [40, 44, 48, 64, 96] as const;
export type TileSize = (typeof TILE_SIZES)[number];

export type IllustrationTileProps = {
  name: IllustrationName;
  size?: TileSize;
  tone?: IllustrationTone;
  scheme?: ColorScheme;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export default function IllustrationTile({ name, size = 64, tone, scheme, style, testID }: IllustrationTileProps) {
  const Art = ILLUSTRATIONS[name] ?? ILLUSTRATIONS.generic;
  const t = tone ?? Art.defaultTone;
  const p = useIllustrationPalette(t, scheme);
  return (
    <View
      testID={testID ?? `illustration-tile-${name}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width: size, height: size, borderRadius: radius.tile, backgroundColor: p.tile, overflow: 'hidden' },
        style,
      ]}
    >
      <Art size={size} tone={t} scheme={scheme} />
    </View>
  );
}

/** A subject's tile: drawing and accent both resolved from the subject. */
export function SubjectTile({
  subject,
  topic,
  size = 64,
  scheme,
  style,
  testID,
}: {
  subject: unknown;
  /** Chapter / lesson title or id: varies the maths drawing (mathArtFor). */
  topic?: string | null;
  size?: TileSize;
  scheme?: ColorScheme;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const name = subjectArtFor(subject, topic);
  const key = subjectAccentKey(subject);
  return <IllustrationTile name={name} tone={key ?? 'general'} size={size} scheme={scheme} style={style} testID={testID} />;
}
