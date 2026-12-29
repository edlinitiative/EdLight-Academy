/**
 * Limyè design tokens — the single source of truth for color, radius, shadow,
 * spacing and type on mobile. Screens should read from here instead of
 * hardcoding hex/spacing so a restyle (or dark mode) happens in one place.
 *
 * Brand azure is #1B6FE0 (matches the web app's Limyè system). A deeper azure
 * is kept for shadow tints and places that need extra contrast.
 */

import { useMemo } from 'react';
import useStore from '../contexts/store';
import { installDefaultFont } from './defaultFont';

// Plus Jakarta Sans for every Text/TextInput that names no family (see defaultFont.tsx).
installDefaultFont();

export type ColorScheme = 'light' | 'dark';
export type Palette = {
  azure: string; azureDeep: string; azureSoft: string; azureBorder: string;
  /** Ground for FILLED buttons carrying white text. Stays deep in both themes:
   *  `azure` is lifted to #4C9AF5 in dark for text/icons, where white-on-it is
   *  only 2.90:1. Use this whenever the label is white. */
  azureFill: string;
  coral: string; coralSoft: string;
  bg: string; surface: string; surfaceAlt: string; border: string; hairline: string;
  ink: string; muted: string; faint: string;
  danger: string; dangerSoft: string; warn: string; warnSoft: string; success: string; successSoft: string;
  /** Ground for filled SUCCESS buttons with white text (`success` is only 2.28:1). */
  successFill: string;
  /** Azure for TEXT that must read at body size: numerals, links, "Voir tout".
   *  `azure` itself is 4.53:1 on the light page ground — a hair over AA — so
   *  anything small or important uses this deeper step (6.4:1 on `bg`). */
  azureInk: string;
  /**
   * Status colours for TEXT and meaning-carrying icons. The base `danger` /
   * `success` / `warn` / `coral` are tuned as bright accents (dots, bars,
   * tints) and fall under AA as text on the light grounds — success #22c55e is
   * 2.16:1 on `bg`, warn #C2680A 3.98:1 (non-text only), danger #ef4444 3.57:1. Use these for
   * any word or glyph a student must read. (Contrast test:
   * src/theme/__tests__/contrast.test.ts)
   */
  dangerInk: string; successInk: string; warnInk: string; coralInk: string;
  /** Ground for filled DANGER buttons with white text (`danger` is 3.76:1). */
  dangerFill: string;
};

export const lightColors: Palette = {
  // Brand
  azure: '#004AAD', // the logo's ink blue (EdLight family, 2026-12)
  azureDeep: '#003A86',
  azureSoft: '#E6EEF9', // opaque tonal wash: current row, secondary buttons (was #EFF5FE)
  azureBorder: '#CCDCF2',
  azureFill: '#004AAD', // white label = 8.1:1
  coral: '#E0532F',
  coralSoft: '#fdeae4',
  // Surfaces — matched to the web (measured 2026-10-17): a cool off-white page
  // ground so white cards read as cards, the web's #E3EAF4 card ring, and the
  // #EEF2F7 grey of its switch tracks and secondary buttons.
  // (was bg #ffffff, surfaceAlt #F6F7F9, border #E7EBF0, hairline #EEF1F5)
  bg: '#FFFFFF', // Boards (2026-12-27): white pages, like the website
  surface: '#F2F5FA', // the one fill that stands in for cards (web --bd-fill)
  surfaceAlt: '#E9EEF5', // switch tracks, grey secondary buttons, image placeholders
  border: '#E3E7EE', // web --bd-rule
  hairline: '#E3E7EE', // rows of a list
  // Text — both greys carry real content (durations, descriptions, form
  // placeholders), so both must clear WCAG AA. The old pair was muted #64748b
  // (4.76:1 on white) over faint #94a3b8, and #94a3b8 was only 2.56:1 on white /
  // 2.37:1 on `bg` — failing everywhere it was used. Each token moved one step
  // darker to keep the two-level hierarchy while lifting contrast.
  // Web marine ink. (was ink #14171F, muted #5F6B7A, faint #64748b)
  ink: '#0E1A33',  // web --bd-ink
  muted: '#586480', // web --bd-slate, 5.9:1 on bg
  faint: '#606A84', // 5.4:1 on bg, 4.9:1 on surface, 4.6:1 on surfaceAlt
  // Status
  danger: '#ef4444',
  dangerSoft: '#fef2f2',
  // Status dots and bars carry meaning (a weak chapter): ≥ 3:1 on every light
  // ground (WCAG 1.4.11). Was #f59e0b, 2.15:1 on white (R11 B #5).
  warn: '#C2680A', // 3.98:1 on bg, 3.64:1 on surface, 3.41:1 on surfaceAlt
  warnSoft: '#fffbeb',
  success: '#22c55e',
  successSoft: '#ecfdf5',
  successFill: '#15803d', // white label = 5.02:1
  azureInk: '#003A86', // 10.1:1 on bg
  dangerInk: '#B91C1C', // 6.13:1 on bg, 5.91:1 on dangerSoft
  successInk: '#15803d', // 4.76:1 on bg and on successSoft
  warnInk: '#B45309', // 4.76:1 on bg, 4.84:1 on warnSoft
  coralInk: '#C2410C', // 4.91:1 on bg
  dangerFill: '#DC2626', // white label = 4.83:1
};

export const darkColors: Palette = {
  // Brand — lift the azure a touch so it stays vivid on a dark ground
  azure: '#6FA0EA',
  azureDeep: '#2E86F0',
  // Every tint is OPAQUE, precomposited over `surface` #131c2e: a translucent
  // fill plus a hairline is the look the founder rejected. (was rgba 0.16/0.35)
  azureSoft: '#1C304E',
  azureBorder: '#2A4A78',
  azureFill: '#2A67CC', // white label = 5.4:1; 3.5:1 against bg so the fill reads as a control
  coral: '#FF7043',
  coralSoft: '#38262E', // was rgba(224,83,47,0.18)
  // Surfaces — deep navy, not pure black
  bg: '#0B1220',
  surface: '#131c2e',
  surfaceAlt: '#1A2436',
  border: '#1F2A3F',   // web dark --bd-rule
  hairline: '#1F2A3F', // rows of a list
  // Text — faint was #6b7a94: only 3.92:1 on `surface` #131c2e. Lifted to clear AA.
  ink: '#eef2f8',
  muted: '#9aa8c0',
  faint: '#8494ad', // 6.08:1 on bg, 5.53:1 on surface
  // Status
  danger: '#f87171',
  dangerSoft: '#382A39',  // was rgba(248,113,113,0.16)
  warn: '#fbbf24',
  warnSoft: '#38362C',    // was rgba(251,191,36,0.16)
  success: '#34d399',
  successSoft: '#18393F', // was rgba(52,211,153,0.16)
  successFill: '#15803d', // white label = 5.02:1
  azureInk: '#8FB6F2',    // 8.0:1 on surface
  // The dark accents are already light enough to read as text.
  dangerInk: '#f87171',  // 6.16:1 on surface
  successInk: '#34d399', // 8.86:1 on surface
  warnInk: '#fbbf24',    // 10.2:1 on surface
  coralInk: '#FF7043',   // 6.20:1 on surface
  dangerFill: '#DC2626', // white label = 4.83:1
};

/**
 * Static light palette — kept as the default export so modules that read
 * `colors.X` at import time keep compiling during the dark-mode rollout. Screens
 * that need to react to the theme should use `useColors()` / `useTheme()`.
 */
export const colors = lightColors;

/**
 * ONE corner (Ted, 2026-12-28): 10pt everywhere, the same as the Academy
 * website's --r (PR #147): buttons, inputs, tiles, tonal blocks, sheet tops,
 * thumbnails, video stills, game icons, bottom bars. Only true circles
 * (avatars, dots, radios, toggles, rings) stay round, via `radius.pill` or
 * size / 2. The older names are kept as aliases of the one value.
 */
export const CORNER = 10;

export const radius = {
  corner: CORNER,
  chip: CORNER,
  pill: 999, // true circles only
  control: CORNER, // buttons, inputs
  tile: CORNER, // inner tiles, chapter-row stills
  card: CORNER, // fill blocks
  hero: CORNER, // the feature block
} as const;

/** Direction A names, now aliases of the one corner (kept so nothing breaks). */
export const radiusA = {
  hero: CORNER, // HeroBlock, continue-lesson card, readiness block
  button: CORNER, // ActionBar primary
  tile: CORNER, // game covers, icon wells
} as const;

/** Loaded via expo-font in App.tsx. ONE family app-wide (Ted, 2026-12-29: "the
 *  font style is not uniform"): Plus Jakarta Sans, per-weight files, so the
 *  fontFamily carries the weight — never also set fontWeight (Android then drops
 *  to the system face). Weights stop at 700; 800 is only the wordmark.
 *  Un-styled <Text>/<TextInput> default to Regular via ./defaultFont. */
export const fonts = {
  /** Body copy, meta, captions — Plus Jakarta Sans 400. */
  regular: 'PlusJakartaSans-Regular',
  /** Labels, secondary emphasis — 500. */
  medium: 'PlusJakartaSans-Medium',
  /** Card titles, row titles, tabs — 600. */
  semibold: 'PlusJakartaSans-SemiBold',
  /** UI emphasis (row titles, selected chips, inline bold) — 600. Was Source
   *  Sans 700, which is narrow and light; Jakarta 700 on ~160 call sites read
   *  heavy, so the token resolves to SemiBold and 700 stays for headingBold. */
  bold: 'PlusJakartaSans-SemiBold',
  /** Page / section / card headings — 600: lighter than before (was 700/800),
   *  hierarchy is carried by size and space, not maximum boldness. */
  heading: 'PlusJakartaSans-SemiBold',
  /** The only 700: primary buttons, badges, small numerals that must punch. */
  headingBold: 'PlusJakartaSans-Bold',
  /** The numbers that carry a screen (streak, readiness %, XP) — 600. Pair with
   *  fontVariant: ['tabular-nums'] (typeScale.numeral does). */
  numeral: 'PlusJakartaSans-SemiBold',
  /** The "edlight." wordmark only — 800. */
  wordmark: 'PlusJakartaSans-ExtraBold',
  /** No 900: kept as an alias so old callers compile; resolves to 700. */
  black: 'PlusJakartaSans-Bold',
  /** Retired serif display voice (2026-10-17): aliases of the heading face. */
  display: 'PlusJakartaSans-SemiBold',
  displayItalic: 'PlusJakartaSans-SemiBold',
} as const;

/**
 * Display ramp — kept for its callers, now in the heading face (Plus Jakarta
 * Sans) instead of the retired serif. Tighter tracking: a heavy geometric sans
 * at size needs negative letter-spacing, as on the web.
 */
export const displayScale = {
  hero:     { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 }, // was 30 (off-scale)
  xl:       { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35 }, // was 26 (off-scale)
  lg:       { fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.35 },
  md:       { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 }, // was 19 (off-scale)
  quiet:    { fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 }, // was 16 (off-scale)
} as const;

/**
 * The type scale — one ramp for the whole app. Each role bundles family (weight),
 * size, line-height and tracking, so hierarchy is deliberate instead of eyeballed.
 * Premium type = contrast between weights + optical tracking, not max boldness.
 */
export const typeScale = {
  // ── Density pass (2026-12-14): matched to the Code app's ramp — Ted found
  //    the old scale too big. Essential text (status/action) stays at 14+. ──
  /** Page title: one per screen, top-left. PJS 600 28. */
  pageTitle: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  /** Sheet / modal heading. PJS 600 22. Tab-root SECTION titles are 17 and go
   *  through components/ui/SectionTitle (P4-R5), not this token. */
  section:   { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  /** Card title. PJS 600 17. */
  cardTitle: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  /** The hero number ("67" sujets, "2/19"). PJS 600 28, tabular. */
  numeral:   { fontFamily: fonts.numeral, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, fontVariant: ['tabular-nums'] as ['tabular-nums'] },
  /** Durations, counts, subtitles. */
  meta:      { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },

  // Legacy keys — aliases so 200+ call sites keep compiling; values moved up.
  // was display SS 24 · h1 SS 22 · h2 SS 18 · title SS 16 · num SS 30
  display:  { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  num:      { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  h1:       { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  h2:       { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  title:    { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  titleSm:  { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 }, // was SS Bold 15
  bodyMd:   { fontFamily: fonts.medium,  fontSize: 15, lineHeight: 21 }, // was 14/20
  // 16 not 17: Plus Jakarta's x-height (536/1000) is ~10% taller than Source
  // Sans 3 (486), so PJS 16 reads like the old SS 17.6 — same optical size.
  body:     { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 }, // was SS 17/24
  label:    { fontFamily: fonts.medium,  fontSize: 13, lineHeight: 18 }, // was 13
  caption:  { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 }, // was 12
  micro:    { fontFamily: fonts.medium,  fontSize: 13, lineHeight: 18 }, // was 11 — the floor
  // RETIRED as an uppercase eyebrow (lead decision 2026-10-17: sentence case
  // everywhere, 14pt floor). The name stays for its callers; it now renders
  // as a sentence-case meta label. was SS Bold 11, tracking 0.6, UPPERCASE.
  overline: { fontFamily: fonts.medium,  fontSize: 13, lineHeight: 18, letterSpacing: 0 },

  /*
   * ── Semantic roles for ESSENTIAL text (audit #15, 2026-10-17) ────────────
   * caption (12) / micro (11) / overline (11) above stay for decoration and
   * secondary metadata (dates, counts, tags). Text a student needs in order to
   * act — a rule, an error, a status, an instruction, a button — must use one
   * of these instead, so it never drops below 14pt before Dynamic Type.
   */
  /** Status / error / state lines ("Hors ligne", "En retard", "Réessaie"). */
  status:      { fontFamily: fonts.medium,  fontSize: 14, lineHeight: 19 },
  /** Rules and instructions that change what the student does next. */
  instruction: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  /** Labels on buttons and other primary controls. */
  action:      { fontFamily: fonts.headingBold, fontSize: 15, lineHeight: 20 },
} as const;

/**
 * Touch comfort. `min` is the smallest hit area for any control (Apple HIG /
 * Material both land on 44–48). Use as minHeight/minWidth, or as hitSlop
 * padding when a control is visually smaller than this.
 */
export const touch = {
  min: 44,
  /** hitSlop that lifts a 36pt icon button to 44pt. */
  slop36: { top: 4, bottom: 4, left: 4, right: 4 },
} as const;

/** Canonical brand gradients — one hero band + the deep "aurora" for completions. */
export const gradients = {
  // Every stop must carry white text: the old top stop #2E86F0 was 3.63:1, so
  // the Dashboard/Profile hero greeting and the user's email sat below AA.
  // Starting at brand azure makes the lightest stop 4.78:1.
  hero: ['#1B6FE0', '#1364D2', '#0857A6'] as const,
  aurora: ['#2E6FE6', '#123A86', '#0A1F52'] as const,
} as const;

/** One shadow recipe, three depths. Brand-tinted so cards feel warm, not gray. */
export const shadow = {
  // Flat content (EdLight family, 2026-12): no soft drop shadow, just a
  // contact edge so a white card reads on the page. Floating UI uses `lg`.
  sm: {
    shadowColor: '#0F1E38',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 1,
    elevation: 1,
  },
  md: {
    shadowColor: '#0F1E38',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 1,
    elevation: 1,
  },
  lg: {
    shadowColor: colors.azureDeep,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 18,
    elevation: 10,
  },
} as const;

/**
 * Lifted surfaces — the premium counterpart to `shadow`.
 *
 * `shadow` above is tuned for cards that sit quietly in a list. These are for
 * the few elements that should read as physically above the page: a selected
 * answer, a hero card, a CTA. The difference is the falloff — a wide, very soft
 * shadow plus a tight contact shadow, rather than one medium blur. A single
 * mid-blur shadow is what makes a surface look stuck to the page rather than
 * floating over it, and it is most of why a screen reads as "flat".
 *
 * Paired with `radius.hero` and NO border: depth should come from light, not
 * from an outline. A 1px border plus a shadow is belt and braces, and reads
 * cheaper than either alone.
 */
export const lift = {
  /** Resting card that should still feel above the page. */
  rest: {
    shadowColor: '#0B1B33',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.07,
    shadowRadius: 24,
    elevation: 6,
  },
  /** The one element in focus — a chosen answer, the primary action. */
  focus: {
    shadowColor: '#0B1B33',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 34,
    elevation: 14,
  },
  /** Brand-tinted glow for a filled azure control, so it throws its own colour. */
  azureGlow: {
    shadowColor: colors.azure,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.38,
    shadowRadius: 26,
    elevation: 12,
  },
} as const;

/**
 * Elevation — the web's deep soft card drop (`0 24px 48px -38px rgba(11,41,107,.45)`).
 * RN has no negative spread, so it is approximated with a low-opacity wide blur.
 */
export function elevationFor(scheme: ColorScheme) {
  return {
    card: scheme === 'dark'
      ? { shadowColor: '#000000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.35, shadowRadius: 24, elevation: 4 }
      : { shadowColor: '#0B296B', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.08, shadowRadius: 24, elevation: 4 },
    /** Small controls that sit on a track: the Segmented thumb, a switch knob. */
    thumb: { shadowColor: '#0F1E38', shadowOffset: { width: 0, height: 1 }, shadowOpacity: scheme === 'dark' ? 0.4 : 0.12, shadowRadius: 3, elevation: 2 },
  } as const;
}
export const elevation = elevationFor('light');

/**
 * The canonical card surface, the EdLight family way (Code's DESIGN.md §3,
 * 2026-12): an opaque `surface` fill one tonal step above `bg`, radius 10,
 * NO ring and NO shadow. Shadows belong to floating layers only (sheets,
 * docked bars: `elevation.card` stays for those). Dense lists draw hairline
 * dividers between their rows, never around a card. borderWidth stays
 * explicit (0) so a state outline can be added without a layout shift.
 */
export function cardSurfaceFor(scheme: ColorScheme) {
  const c = scheme === 'dark' ? darkColors : lightColors;
  return { backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 0, borderColor: 'transparent' };
}

/** The canonical card surface (light, static) — prefer useTheme().cardSurface. */
export const cardSurface = cardSurfaceFor('light');
/** The one hero/feature card per page: cardSurface at radius 24. */
export const featureSurface = { ...cardSurface, borderRadius: radius.hero };

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 16, // standard screen gutter + section rhythm (Code: 16)
  xxl: 24,
} as const;

/**
 * Responsive breakpoints (points). A device is "tablet" at ≥ `tablet` in its
 * shorter/handled dimension. Kept here so screens + the useResponsive hook share
 * one source of truth. See src/hooks/useResponsive.ts.
 */
export const breakpoints = {
  tablet: 700,   // iPad mini portrait is 744pt wide; 700 catches all iPads
  wide: 1000,    // large iPad landscape / Split View full
} as const;

/**
 * Layout caps for wide screens. On phones content is full-bleed (cap ignored);
 * on tablets we center a column so cards/text don't stretch edge-to-edge.
 *  - readable: single-column reading/list width (dashboard, profile, exams list)
 *  - form: narrow single-input flows (auth, modals)
 */
export const layout = {
  readableMaxWidth: 720,
  formMaxWidth: 520,
} as const;

/** Brand-tinted shadow depths for a given palette (softer on dark grounds). */
export function shadowsFor(scheme: ColorScheme) {
  const c = scheme === 'dark' ? '#000000' : lightColors.azureDeep;
  const o = scheme === 'dark' ? 1.6 : 1; // dark shadows need more opacity to read
  return {
    sm: { shadowColor: c, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04 * o, shadowRadius: 6, elevation: 1 },
    md: { shadowColor: c, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05 * o, shadowRadius: 10, elevation: 3 },
    lg: { shadowColor: c, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.10 * o, shadowRadius: 18, elevation: 10 },
  } as const;
}

/** The current color scheme, from the store. */
export function useColorScheme(): ColorScheme {
  return useStore((s) => s.theme) === 'dark' ? 'dark' : 'light';
}

/** The active palette for the current theme. */
export function useColors(): Palette {
  return useColorScheme() === 'dark' ? darkColors : lightColors;
}

/**
 * Everything a screen needs, themed: colors, radius, spacing, shadows, and a
 * ready-made card surface. Memoized per scheme.
 */
export function useTheme() {
  const scheme = useColorScheme();
  return useMemo(() => {
    const c = scheme === 'dark' ? darkColors : lightColors;
    const sh = shadowsFor(scheme);
    return {
      scheme,
      isDark: scheme === 'dark',
      colors: c,
      radius,
      spacing,
      typeScale,
      displayScale,
      fonts,
      gradients,
      shadow: sh,
      lift,
      elevation: elevationFor(scheme),
      cardSurface: cardSurfaceFor(scheme),
      featureSurface: { ...cardSurfaceFor(scheme), borderRadius: radius.hero },
    };
  }, [scheme]);
}

/** Subject / accent color for a course, with a safe fallback. */
export function courseTint(c?: string): string {
  return c && /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.test(c) ? c : lightColors.azure;
}
