/**
 * The Arène's visual world — competition surfaces only.
 *
 * Learning screens keep the calm Estil Klè theme (theme/theme.ts). The Arena
 * hub, lobby, doors, live play, watching and results use THIS module, so that
 * walking from a lesson into the championship is visibly walking into a
 * different place: night, illuminated signage, enamel crests, gold that is
 * only ever earned. It mirrors the web's night (src/styles/arenaNight.css)
 * and the brief (docs/design/2026-10-17-arena-visual-motion-broadcast-brief.md):
 *
 *  - Coral (#FF6A45) identifies the PRIMARY ACTION, and nothing else. Its text
 *    is marine (#12213A), not white: white on coral is 2.9:1 and fails for a
 *    button label; marine on coral is ~6:1.
 *  - Gold identifies EARNED achievement (a confirmed champion, a prize). Never
 *    decoration, never a provisional result.
 *  - School colours (art/crest palette) personalise crests and banners only.
 *  - Buttons are FLAT: no pressed-down shadow, no gradient. Depth lives in the
 *    world art, not in the controls.
 *
 * The night is the same in light and dark mode on purpose — like the web,
 * there is no light/dark switch inside the Arène. Every text colour below is
 * measured against `bg` and `surface` at >= 4.5:1 (see the contrast test).
 */

import type { TextStyle } from 'react-native';
import { fonts, darkColors, lightColors, useColors, type Palette } from './theme';
import useStore from '../contexts/store';

const TABULAR: TextStyle['fontVariant'] = ['tabular-nums'];

export const arenaColors = {
  /** The sky behind everything. */
  bg: '#050B1A',
  bgAccent: '#0A1428',
  /**
   * Cards and panels — OPAQUE tonal steps, never a translucent fill under a
   * hairline (Ted, Oct 17: "border with transparent fill" reads as generic).
   * Depth is the step between page → surface → raised, not an outline.
   */
  surface: '#13243F',
  /** Inset wells inside a surface (a crest tile, a quiet row). */
  surfaceAlt: '#0E1C33',
  surfaceRaised: '#1C3254',
  /** Secondary (non-coral) buttons and progress tracks. */
  secondary: '#1F3456',
  /**
   * Kept for layout stability: neutral outlines are transparent, so a state
   * border (correct / wrong / picked) can appear without the box shifting.
   */
  border: 'transparent',
  borderStrong: 'transparent',
  /** Rule between list rows (Boards). */
  hairline: '#1F3456',

  ink: '#F1F5FF',
  inkSoft: '#DCE6FF',
  muted: '#A3B5DC',
  /** Lowest text tone still allowed for essential text (>= 4.5:1 on surface). */
  faint: '#8DA2CF',

  /** Primary action. */
  coral: '#FF6A45',
  coralPressed: '#E9532F',
  /** Text and icons on coral. */
  onCoral: '#12213A',
  marine: '#12213A',

  /** Earned achievement only. */
  gold: '#FFC24A',
  goldSoft: '#343A41',
  onGold: '#12213A',

  /** Information / live signal. */
  signal: '#5EA2FF',
  signalSoft: '#1E365A',

  success: '#3DDC97',
  successSoft: '#193E4B',
  warn: '#FFB547',
  warnSoft: '#343840',
  danger: '#FF7A7A',
  dangerSoft: '#343047',

  /** Live indicator dot. */
  live: '#FF5A5F',
} as const;

export type ArenaColors = { [K in keyof typeof arenaColors]: string };

/** The night palette by its own name: the Arène art band (ArenaCity, the
 *  world art), share cards and the live stage keep it. */
export const nightColors = arenaColors;

/**
 * Boards (2026-12-27): the Arène family moved onto the website's light system
 * (src/styles/bd-arena.css). White pages, one square fill, hairlines between
 * rows, ONE ink-blue primary per screen, Plus Jakarta for names and numbers.
 * The night survives once per screen, contained, as the art band.
 *
 * Same keys as `arenaColors`, so a screen swaps palettes without changing its
 * structure. The old slots keep their meaning:
 *  - `coral` is still "the primary action", now EdLight ink blue, white label
 *    (`onCoral`);
 *  - `gold` is still "earned", now a deep amber that reads as text on white;
 *  - `signal` is the blue for information and links.
 * Values follow the app theme (light / dark) at read time.
 */
const boardLight: ArenaColors = {
  bg: lightColors.bg,
  bgAccent: lightColors.surface,
  surface: lightColors.surface,
  surfaceAlt: lightColors.surface,
  surfaceRaised: lightColors.surfaceAlt,
  secondary: lightColors.surfaceAlt,
  border: 'transparent',
  borderStrong: 'transparent',
  hairline: lightColors.hairline,
  ink: lightColors.ink,
  inkSoft: '#26324D',
  muted: lightColors.muted,
  faint: lightColors.faint,
  coral: lightColors.azureFill,
  coralPressed: lightColors.azureDeep,
  onCoral: '#FFFFFF',
  marine: lightColors.ink,
  gold: '#9A6200',
  goldSoft: '#FBF1DC',
  onGold: '#FFFFFF',
  signal: lightColors.azure,
  signalSoft: '#E8EFFA',
  success: '#0F7A43',
  successSoft: '#E6F3EC',
  warn: '#B45309',
  warnSoft: '#FDF1E3',
  danger: '#C62828',
  dangerSoft: '#FBEAEA',
  live: '#C62828',
};
const boardDark: ArenaColors = {
  bg: darkColors.bg,
  bgAccent: darkColors.surface,
  surface: darkColors.surface,
  surfaceAlt: darkColors.surface,
  surfaceRaised: darkColors.surfaceAlt,
  secondary: darkColors.surfaceAlt,
  border: 'transparent',
  borderStrong: 'transparent',
  hairline: darkColors.hairline,
  ink: darkColors.ink,
  inkSoft: '#D5DDEA',
  muted: darkColors.muted,
  faint: darkColors.faint,
  coral: darkColors.azureFill,
  coralPressed: '#2459B0',
  onCoral: '#FFFFFF',
  marine: '#12213A',
  gold: '#FBBF24',
  goldSoft: '#38362C',
  onGold: '#12213A',
  signal: darkColors.azure,
  signalSoft: '#16233B',
  success: '#34d399',
  successSoft: '#18393F',
  warn: '#fbbf24',
  warnSoft: '#38362C',
  danger: '#f87171',
  dangerSoft: '#382A39',
  live: '#f87171',
};
export const boardPalettes = { light: boardLight, dark: boardDark } as const;

function currentScheme(): 'light' | 'dark' {
  try {
    return (useStore as any).getState?.()?.theme === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** The Boards Arène palette, read at render time (follows light / dark). */
export const arenaBoard: ArenaColors = Object.keys(boardLight).reduce((acc, k) => {
  Object.defineProperty(acc, k, { enumerable: true, get: () => boardPalettes[currentScheme()][k as keyof ArenaColors] });
  return acc;
}, {} as ArenaColors);

/**
 * Competitive type ramp. The UI sans at heavier sizes for numbers and names —
 * tabular figures everywhere a number changes. Nothing that a student needs
 * in order to act (rules, status, errors, buttons) is below 14pt.
 */
export const arenaType: Record<
  'score' | 'hero' | 'title' | 'name' | 'body' | 'status' | 'action' | 'label' | 'num',
  TextStyle
> = {
  /** The one big number on a screen: a countdown, a rank. 28 (sweep, Dec 29:
   *  "sizes are way too big"); a lone hero number may override to 34. */
  score: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, fontVariant: TABULAR },
  /** Pushed-screen title / one headline: 22. */
  hero: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35 },
  /** Section title: 17 semibold (matches the shared SectionTitle). */
  title: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  /** Row title: 15 medium. */
  name: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  /** Body: 15 regular, ~1.45 line height. */
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  /** Status, errors, rules: 14 regular (was medium — one bold level). */
  status: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  action: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  /** Small labels / meta over a value ("Ton école"). Sentence case, never uppercase. */
  label: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Tabular numbers in rows. */
  num: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, fontVariant: TABULAR },
};

/**
 * One shape language (Ted, Nov 2026: "shapes are weird"): rounded
 * rectangles everywhere — 10 for cards, 8 for controls and tiles (density pass, Dec 2026). No
 * capsules: status is a word, never a pill.
 */
export const arenaRadius = {
  card: 10, // one corner app-wide (sweep, Dec 29) — boards are no longer square
  control: 10,
  chip: 10,
  tile: 10,
} as const;

/** Minimum touch height for Arena controls. */
export const ARENA_TOUCH = 48;

/**
 * The night, shaped like the app's Palette — so an existing competition
 * screen can swap `useColors()` for `arenaPalette` and keep its structure.
 * `azure*` becomes the Arène's blue signal; filled azure grounds stay deep
 * enough for a white label. Primary actions should use the coral ArenaButton
 * (components/arena/ArenaKit), not `azureFill`.
 */
export const arenaPalette: Palette = {
  azure: arenaColors.signal,
  azureDeep: '#2F6FD0',
  azureSoft: arenaColors.signalSoft,
  azureBorder: '#2D5082',
  azureFill: '#2F6FD0',
  coral: arenaColors.coral,
  coralSoft: '#342E40',
  bg: arenaColors.bg,
  surface: arenaColors.surface,
  surfaceAlt: arenaColors.surfaceAlt,
  border: arenaColors.border,
  hairline: arenaColors.secondary,
  ink: arenaColors.ink,
  muted: arenaColors.muted,
  faint: arenaColors.faint,
  danger: arenaColors.danger,
  dangerSoft: arenaColors.dangerSoft,
  warn: arenaColors.warn,
  warnSoft: arenaColors.warnSoft,
  success: arenaColors.success,
  successSoft: arenaColors.successSoft,
  successFill: '#13845A',
  azureInk: arenaColors.signal,
  // The night accents are already light enough to read as text.
  dangerInk: arenaColors.danger,
  successInk: arenaColors.success,
  warnInk: arenaColors.warn,
  coralInk: arenaColors.coral,
  dangerFill: '#DC2626',
};

/**
 * The palette Arène screens read through a hook. Boards (2026-12-27): the
 * Arène family is on the app theme now, so this follows light / dark like
 * `useColors()`. `arenaPalette` (the night) stays for the art band.
 */
export function useArenaColors(): Palette {
  return useColors();
}
