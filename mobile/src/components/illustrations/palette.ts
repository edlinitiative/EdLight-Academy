/**
 * Illustration palette: every colour in the illustration set comes from here,
 * and every value here is derived from the theme (theme/subjectAccent's
 * SUBJECT_ACCENTS and the light/dark palettes). No raw hex lives in the art.
 *
 * One accent per drawing, worked into four flat tones (no gradients):
 *   tile   the pastel ground of <IllustrationTile> (accent washed into the page)
 *   halo   the soft disc behind the drawing, one step deeper than the tile
 *   mid    the secondary fill (liquid, bars, shadows, back cards)
 *   deep   the accent itself: outlines (<= 2 units), key shapes, the dot
 *   paper  the light shape (a page, a flask, a window), near-white
 *
 * Dark mode washes the dark accent into the navy `surface` instead of white,
 * so the tiles sit on the dark ground at the same quiet weight.
 */
import { useMemo } from 'react';
import { SUBJECT_ACCENTS, type SubjectAccentKey } from '../../theme/subjectAccent';
import { lightColors, darkColors, useColorScheme, type ColorScheme } from '../../theme/theme';

/** A subject accent, or the brand ink blue. */
export type IllustrationTone = SubjectAccentKey | 'brand';

export type IllustrationPalette = {
  tile: string;
  halo: string;
  mid: string;
  deep: string;
  paper: string;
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
  if (tone === 'brand') return scheme === 'dark' ? darkColors.azure : lightColors.azure;
  return (SUBJECT_ACCENTS[tone] ?? SUBJECT_ACCENTS.general)[scheme];
}

export function illustrationPalette(tone: IllustrationTone, scheme: ColorScheme = 'light'): IllustrationPalette {
  const accent = toneAccent(tone, scheme);
  if (scheme === 'dark') {
    const ground = darkColors.surface;
    return {
      tile: mix(accent, ground, 0.2),
      halo: mix(accent, ground, 0.3),
      mid: mix(accent, ground, 0.58),
      deep: accent,
      paper: mix(darkColors.ink, accent, 0.88),
    };
  }
  const ground = lightColors.bg;
  return {
    tile: mix(accent, ground, 0.11),
    halo: mix(accent, ground, 0.17),
    mid: mix(accent, ground, 0.42),
    deep: accent,
    paper: ground,
  };
}

/** Themed palette; `scheme` overrides the app theme (the catalogue shows both). */
export function useIllustrationPalette(tone: IllustrationTone, scheme?: ColorScheme): IllustrationPalette {
  const appScheme = useColorScheme();
  const s = scheme ?? appScheme;
  return useMemo(() => illustrationPalette(tone, s), [tone, s]);
}
