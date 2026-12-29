/**
 * A pastel cover: the illustration's motif recomposed for the box (scaled in,
 * the width filled by the soft disc and a low ground band; see
 * ./base), on its ground. The pack's 'Recommandé' / 'Les séries' cards.
 * Used where real artwork is missing (subject grid cards, recommended / series
 * cards, video thumbnails, objective tiles).
 *
 *   aspect 'square' 1:1, 'wide' 16:9, 'card' 4:3
 *   play      centred play disc (video thumbnails)
 *   duration  bottom-right badge, e.g. "12:40"
 * Corner = theme `radius.tile` (10). Flat: no border, no shadow.
 */
import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { radius, fonts, type ColorScheme } from '../../theme/theme';
import { subjectAccentKey } from '../../theme/subjectAccent';
import { ILLUSTRATIONS, type IllustrationName } from './registry';
import { subjectArtFor } from './subjectIllustration';
import { useIllustrationPalette, type IllustrationTone } from './palette';

export type CoverAspect = 'square' | 'wide' | 'card';
const RATIO: Record<CoverAspect, number> = { square: 1, wide: 9 / 16, card: 3 / 4 };

export type IllustrationCoverProps = {
  name?: IllustrationName;
  subject?: unknown;
  /** Chapter / lesson title or id: varies the maths drawing (mathArtFor) and the
   *  cover's composition (which side the motif sits), so a grid of covers differs. */
  topic?: string | null;
  width: number;
  /** Composition key when `name` is given (e.g. the chapter id): which side the motif sits. */
  seed?: string;
  aspect?: CoverAspect;
  duration?: string;
  play?: boolean;
  tone?: IllustrationTone;
  scheme?: ColorScheme;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export default function IllustrationCover({
  name, subject, topic, seed, width, aspect = 'wide', duration, play, tone, scheme, style, testID,
}: IllustrationCoverProps) {
  const resolved: IllustrationName = name ?? (subject !== undefined ? subjectArtFor(subject, topic) : 'generic');
  const Art = ILLUSTRATIONS[resolved] ?? ILLUSTRATIONS.generic;
  const t: IllustrationTone = tone ?? (subject !== undefined && !name ? subjectAccentKey(subject) ?? 'general' : Art.defaultTone);
  const p = useIllustrationPalette(t, scheme);
  const height = Math.round(width * RATIO[aspect]);
  const disc = Math.max(24, Math.min(44, Math.round(height * 0.3)));
  return (
    <View
      testID={testID ?? `illustration-cover-${resolved}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: radius.tile, backgroundColor: p.tile, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
        style,
      ]}
    >
      <Art width={width} height={height} tone={t} scheme={scheme} seed={seed ?? topic ?? undefined} cover />
      {play ? (
        <View
          style={{ position: 'absolute', width: disc, height: disc, borderRadius: disc / 2, backgroundColor: 'rgba(14,26,51,0.55)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Svg width={disc * 0.42} height={disc * 0.42} viewBox="0 0 24 24">
            <Path d="M8 5.5v13l10.5-6.5z" fill="#FFFFFF" />
          </Svg>
        </View>
      ) : null}
      {duration ? (
        // Same chip as ui/LessonStill: the type scale's 13, one small radius.
        <View style={{ position: 'absolute', right: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(14,26,51,0.78)' }}>
          <Text maxFontSizeMultiplier={1.1} style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, fontVariant: ['tabular-nums'] }}>{duration}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Cover for a subject: drawing and accent both resolved from the subject. */
export function SubjectCover(props: Omit<IllustrationCoverProps, 'name'> & { subject: unknown }) {
  return <IllustrationCover {...props} />;
}
