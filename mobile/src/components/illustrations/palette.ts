/**
 * Illustration palette: every colour in the illustration set comes from here,
 * and every value here is derived from the theme (theme/subjectAccent's
 * SUBJECT_ACCENTS and the light/dark palettes). No raw hex lives in the art.
 *
 * One accent per drawing, worked into flat OPAQUE tones (no gradients, no
 * alpha, so a drawing reads the same on any ground). Each tone is the accent
 * washed into the tile ground by a fixed amount, matching the design pack's
 * opacities:
 *   tile    the pastel ground of a tile or cover
 *   halo    the soft large disc behind the motif (pack 9 %)
 *   ring    the dashed ring and other faint lines (pack 23 %)
 *   soft    distant hills, the shaded face of a light shape (~20 %)
 *   mid     back planes, near hills (~35 %)
 *   half    a second plane over `mid` (~50 %)
 *   strong  liquid, near mountains (~65 %)
 *   deep    the accent itself: solid silhouettes, outlines
 *   paper   the light face of a shape (a page, a flask). White in light mode;
 *           in dark mode the accent washed into the navy surface, so pages
 *           never glow white on the dark ground.
 *   ink     the outline of every drawn object; shadow the hard offset under
 *           hero shapes; gold the one small goal / done accent (see below).
 *
 * Tones beyond the subject accents: 'brand' (logo ink blue), 'forest' (Mon
 * école, the pack's deep green), 'gold' (Arène, the pack's trophy gold). Both
 * are mixed from theme tokens, not new hex.
 */
import { useMemo } from 'react';
import { SUBJECT_ACCENTS, type SubjectAccentKey } from '../../theme/subjectAccent';
import { lightColors, darkColors, useColorScheme, type ColorScheme } from '../../theme/theme';

/** A subject accent, the brand ink blue, or one of the two section tones. */
export type IllustrationTone = SubjectAccentKey | 'brand' | 'forest' | 'gold';

export type IllustrationPalette = {
  tile: string;
  halo: string;
  ring: string;
  soft: string;
  mid: string;
  half: string;
  strong: string;
  deep: string;
  paper: string;
  /** Outline of every drawn object (Code's 2-unit navy line). Light: the
   *  marine ink tinted with the accent; dark: the accent lifted toward white,
   *  so the motif clears 3:1 on the dark tile. */
  ink: string;
  /** The hard offset under the 1-3 hero shapes. Light: = ink; dark: the page
   *  ground, a darker drop under the lit motif. */
  shadow: string;
  /** The one small accent meaning goal / done / verified (Code's gold),
   *  the theme's amber. */
  gold: string;
  /** Terracotta (handoff palette #D47756): Haitian architecture roofs and
   *  ochre maps, Mon école's warm note. Coral mixed with the bronze accent. */
  warm: string;
  /** Ground planes that run the full width of a tile or cover (hills, the
   *  floor under a wall). Dark mode keeps them low (~L 25 %) so a warm ground
   *  never outshines the motif (R3: ochre grounds were too loud in dark). */
  ground: string;
};

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `a` blended over `b`: amount 1 = all `a`, 0 = all `b`. Opaque result. */
export function mix(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const t = Math.max(0, Math.min(1, amount));
  const ch = (x: number, y: number) => Math.round(x * t + y * (1 - t)).toString(16).padStart(2, '0');
  return `#${ch(ar, br)}${ch(ag, bg)}${ch(ab, bb)}`.toUpperCase();
}

export function toneAccent(tone: IllustrationTone, scheme: ColorScheme): string {
  const c = scheme === 'dark' ? darkColors : lightColors;
  const A = (k: SubjectAccentKey) => SUBJECT_ACCENTS[k][scheme];
  if (tone === 'brand') return c.azure;
  // The pack's school green: emerald deepened toward the ink (light), or
  // emerald toward teal (dark; never lime).
  if (tone === 'forest') return scheme === 'dark' ? mix(A('chemistry'), A('languages'), 0.6) : mix(A('chemistry'), c.ink, 0.72);
  // The pack's trophy gold: bronze warmed with the amber warning yellow.
  if (tone === 'gold') return mix(A('history'), darkColors.warn, scheme === 'dark' ? 0.5 : 0.55);
  return (SUBJECT_ACCENTS[tone] ?? SUBJECT_ACCENTS.general)[scheme];
}

export function illustrationPalette(tone: IllustrationTone, scheme: ColorScheme = 'light'): IllustrationPalette {
  const accent = toneAccent(tone, scheme);
  const dark = scheme === 'dark';
  const tile = dark ? mix(accent, darkColors.surface, 0.2) : mix(accent, lightColors.bg, 0.12);
  const over = (a: number) => mix(accent, tile, a);
  return {
    tile,
    halo: over(0.09),
    ring: over(0.23),
    soft: over(0.2),
    mid: over(0.35),
    half: over(0.5),
    strong: over(0.65),
    deep: accent,
    paper: dark ? mix(accent, darkColors.surface, 0.34) : lightColors.bg,
    ink: dark ? mix(accent, lightColors.bg, 0.62) : mix(accent, lightColors.ink, 0.3),
    shadow: dark ? darkColors.bg : mix(accent, lightColors.ink, 0.3),
    gold: mix(darkColors.warn, SUBJECT_ACCENTS.history[scheme], 0.8),
    warm: dark
      ? mix(mix(darkColors.coral, SUBJECT_ACCENTS.history.dark, 0.5), darkColors.surface, 0.66)
      : mix(mix(lightColors.coral, SUBJECT_ACCENTS.history.light, 0.6), lightColors.bg, 0.82),
    ground: dark ? over(0.26) : over(0.42),
  };
}

/** Themed palette; `scheme` overrides the app theme (the catalogue shows both). */
export function useIllustrationPalette(tone: IllustrationTone, scheme?: ColorScheme): IllustrationPalette {
  const appScheme = useColorScheme();
  const s = scheme ?? appScheme;
  return useMemo(() => illustrationPalette(tone, s), [tone, s]);
}
