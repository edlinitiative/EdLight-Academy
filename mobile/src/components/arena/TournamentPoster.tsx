/**
 * TournamentPoster — a tournament's face: its template's colour and large art,
 * the name in front, the same on the creation page (live preview) and on the
 * tournament itself.
 */
import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import { gameArtSpec, gameMotif } from '../games/gameArt';
import { fonts, CORNER, useTheme } from '../../theme/theme';
import type { TournamentTemplate } from '../../../../shared/tournois/themes';

/** In dark mode the deeper fills merge into the page; the raised tone holds. */
export function useTemplateFill(template: TournamentTemplate): string {
  const { isDark } = useTheme();
  return isDark ? template.raised : template.bg;
}

/** Squared paper and the citadel's crenels run edge to edge: no square cut. */
function Spread({ theme }: { theme: 'maths' | 'ayiti' }) {
  return (
    // The wrapping view ignores the card's padding, which an Svg alone does not.
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <G stroke="#FFFFFF" strokeOpacity={theme === 'maths' ? 0.08 : 0.09} strokeWidth={theme === 'maths' ? 1.5 : 10} fill="none">
        {theme === 'maths'
          ? Array.from({ length: 16 }, (_, i) => (
              <G key={i}>
                <Line x1={i * 30} y1={0} x2={i * 30} y2={480} />
                <Line x1={0} y1={i * 30} x2={480} y2={i * 30} />
              </G>
            ))
          : [0, 1].map((i) => (
              <Path key={i} d={`M-10 ${34 + i * 30}${'h30v-22h30v22'.repeat(8)}`} />
            ))}
      </G>
    </Svg>
    </View>
  );
}

/** Each template's own drawing behind its art, so no two posters read alike. */
function Pattern({ theme }: { theme: TournamentTemplate['id'] }) {
  const line = { stroke: '#FFFFFF', strokeOpacity: 0.09, fill: 'none' } as const;
  switch (theme) {
    case 'sciences': // orbits
      return (
        <G {...line} strokeWidth={6}>
          {[0, 60, 120].map((a) => (
            <Ellipse key={a} cx={120} cy={120} rx={114} ry={52} transform={`rotate(${a} 120 120)`} />
          ))}
        </G>
      );
    case 'langues': // speech, two voices
      return (
        <G {...line} strokeWidth={10}>
          <Path d="M24 34h132a12 12 0 0 1 12 12v78a12 12 0 0 1-12 12H76l-34 30v-30H24a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12z" />
          <Rect x={88} y={96} width={140} height={100} rx={12} />
        </G>
      );
    case 'finale': // rays behind a winner
      return (
        <G stroke="none" fill="#FFFFFF" fillOpacity={0.06}>
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
            <Path key={a} d="M120 120L107 6h26z" transform={`rotate(${a} 120 120)`} />
          ))}
        </G>
      );
    default: // rings
      return (
        <G {...line} strokeWidth={14}>
          <Circle cx={120} cy={120} r={104} />
          <Circle cx={120} cy={120} r={78} />
        </G>
      );
  }
}

export default function TournamentPoster({
  template,
  title,
  lines,
  testID,
}: {
  template: TournamentTemplate;
  /** The tournament's name (or what stands for it while it has none). */
  title: string;
  /** Quiet facts under it, one per line. */
  lines: string[];
  testID?: string;
}) {
  const fill = useTemplateFill(template);
  const Motif = gameMotif(template.art);
  return (
    <View testID={testID} style={{ borderRadius: CORNER, backgroundColor: fill, minHeight: 150, padding: 16, justifyContent: 'flex-end', overflow: 'hidden' }}>
      {template.id === 'maths' || template.id === 'ayiti' ? <Spread theme={template.id} /> : null}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', right: -18, top: -14 }}>
        {/* Wider than the art so the drawing is never cut square. */}
        {template.id !== 'maths' && template.id !== 'ayiti' ? (
          <Svg width={240} height={240} style={{ position: 'absolute', left: -32, top: -32 }}>
            <Pattern theme={template.id} />
          </Svg>
        ) : null}
        <View style={{ width: 176, height: 176, alignItems: 'center', justifyContent: 'center' }}>
          <Motif size={128} tone={gameArtSpec(template.art).tone} />
        </View>
      </View>
      <View style={{ gap: 2, paddingTop: 56, paddingRight: 96 }}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, color: '#FFFFFF' }}>{title}</Text>
        {lines.filter(Boolean).map((line, i) => (
          <Text key={line} numberOfLines={i === 0 ? 1 : 2} adjustsFontSizeToFit={i === 0} minimumFontScale={0.9} style={{ fontFamily: i === 0 ? fonts.semibold : fonts.regular, fontSize: 13, lineHeight: 18, color: i === 0 ? template.accent : '#E6E9F2' }}>
            {/* A number never parts from its unit ("20 s"). */}
            {line.replace(/(\d) /g, '$1\u00a0')}
          </Text>
        ))}
      </View>
    </View>
  );
}
