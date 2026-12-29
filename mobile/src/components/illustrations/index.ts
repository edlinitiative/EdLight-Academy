/**
 * EdLight Academy illustration set: flat, geometric, 2-3 tones of one accent
 * on a pastel tile. Every colour derives from theme/subjectAccent through
 * ./palette, so light and dark both come for free.
 *
 * Use <IllustrationTile name="..." /> or <SubjectTile subject="..." /> in
 * screens; the bare art components are for the rare place with its own ground.
 * Review the whole set in the dev catalogue: edlight://dev/illustrations.
 */
export * from './registry';
export { subjectIllustrationName, subjectArtFor, mathArtFor, MATH_ARTS, type MathArtName } from './subjectIllustration';
export { default as IllustrationTile, SubjectTile, TILE_SIZES, type TileSize } from './IllustrationTile';
export { default as IllustrationCover, SubjectCover, type CoverAspect, type IllustrationCoverProps } from './IllustrationCover';
export { illustrationPalette, useIllustrationPalette, type IllustrationTone, type IllustrationPalette } from './palette';
export { ART_SLOTS, artFor, type ArtSlot, type ArtSlotKey } from './slots';
export { default as SchoolHouseGlyph, type SchoolHouseGlyphProps } from './SchoolHouseGlyph';
export type { IllustrationProps, IllustrationComponent } from './base';
