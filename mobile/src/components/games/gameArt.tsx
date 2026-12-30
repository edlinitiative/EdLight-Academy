/**
 * Game art — one flat cover per Academy game, Arène mode and trivia theme.
 *
 * P4 (Ted's design pack, 2026-12-28): the glossy gradient app icons are gone.
 * Every game now speaks the pack's illustration language, the same as the
 * subject and section art: a pastel tile and the soft disc (no "+" marks),
 * and one filled duotone motif in a single accent. The construction
 * idea still comes from the EdLight Code app's game-art.tsx (one composition
 * per game, crisp outline, hero shapes, whole-number coordinates); the ground
 * and palette come from the pack, so the games sit quietly next to the rest
 * of the screen in light and dark.
 *
 * Each id maps to a motif (illustrations/GameArts for the games, the shared
 * set for themes that already have one) and an accent. Accents are chosen so
 * the six games of the Jeux grid, and the Arène modes, are all different.
 * Decorative: hidden from accessibility.
 */
import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { CORNER } from '../../theme/theme';
import { ILLUSTRATIONS, type IllustrationName } from '../illustrations/registry';
import { GAME_MOTIFS, type GameMotifName } from '../illustrations/GameArts';
import { useIllustrationPalette, type IllustrationTone } from '../illustrations/palette';
import type { IllustrationComponent } from '../illustrations/base';

export type GameArtSpec = { art: GameMotifName | IllustrationName; tone: IllustrationTone };

export const GAME_ART: Record<string, GameArtSpec> = {
  // The six games (data/games) + the Défi du jour.
  trivia: { art: 'bulb', tone: 'math' },
  'vrai-faux': { art: 'truefalse', tone: 'health' },
  memoire: { art: 'memoryCards', tone: 'physics' },
  'mo-kache': { art: 'wordtiles', tone: 'chemistry' },
  calcul: { art: 'calculator', tone: 'economics' },
  suites: { art: 'sequence', tone: 'languages' },
  daily: { art: 'target', tone: 'art' },
  // Trivia themes (data/triviaData ids).
  maths_eclair: { art: 'math', tone: 'math' },
  chimie_symboles: { art: 'chemistry', tone: 'chemistry' },
  bio_corps: { art: 'svt', tone: 'svt' },
  anglais_vocab: { art: 'english', tone: 'languages' },
  capitals: { art: 'spanish', tone: 'informatics' },
  currencies: { art: 'coins', tone: 'economics' },
  flags: { art: 'flag', tone: 'general' },
  histoire_haiti: { art: 'citadel', tone: 'history' },
  geo_haiti: { art: 'mapHaiti', tone: 'languages' },
  culture_haiti: { art: 'art', tone: 'art' },
  personnalites_haiti: { art: 'portrait', tone: 'gold' },
  proverbes_haiti: { art: 'kreyol', tone: 'kreyol' },
  sciences: { art: 'physics', tone: 'physics' },
  symboles_haiti: { art: 'palm', tone: 'forest' },
  sport_haiti: { art: 'ball', tone: 'chemistry' },
  // Arène modes.
  'arena-quick': { art: 'quiz', tone: 'math' },
  'arena-duel': { art: 'duel', tone: 'physics' },
  'arena-room': { art: 'key', tone: 'languages' },
  'arena-story': { art: 'ladder', tone: 'history' },
  'arena-school': { art: 'school', tone: 'forest' },
  'arena-activity': { art: 'economics', tone: 'informatics' },
  'arena-champ': { art: 'arena', tone: 'gold' },
  'arena-live': { art: 'broadcast', tone: 'health' },
};

const FALLBACK: GameArtSpec = { art: 'generic', tone: 'general' };

export function gameArtSpec(id: string): GameArtSpec {
  return GAME_ART[id] ?? FALLBACK;
}

/** A game's bare motif (no tile), for drawing it on a band (ArenaBandHeader). */
export function gameMotif(id: string): IllustrationComponent {
  return motif(gameArtSpec(id).art);
}

function motif(art: GameArtSpec['art']): IllustrationComponent {
  return (GAME_MOTIFS as Record<string, IllustrationComponent>)[art] ?? ILLUSTRATIONS[art as IllustrationName] ?? ILLUSTRATIONS.generic;
}

export interface GameArtProps {
  gameId: string;
  /** Side in points. Default 64 (the app-icon tile). */
  size?: number;
  /** Corner radius; defaults to the app's one corner (CORNER, 10pt). */
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** The game's cover: its motif on its pastel tile, square. */
export const GameArt = memo(function GameArt({ gameId, size = 64, radius, style }: GameArtProps) {
  const spec = gameArtSpec(gameId);
  const Art = motif(spec.art);
  const p = useIllustrationPalette(spec.tone);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`game-art-${gameId}`}
      style={[{ width: size, height: size, borderRadius: radius ?? CORNER, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: p.tile }, style]}
    >
      <Art size={size} tone={spec.tone} />
    </View>
  );
});

export default GameArt;
