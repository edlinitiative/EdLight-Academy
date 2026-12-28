/**
 * Subject accents (Ted, 2026-12-28): ONE quiet colour per subject, used ONLY on
 * the subject's line icon and its progress bar. Never a background, never text,
 * never a button. Everything else in the app stays ink blue on white.
 *
 * Each value clears 3:1 (WCAG 1.4.11, non-text) against bg, surface and
 * surfaceAlt in its theme (theme/__tests__/contrast.test.ts). Light values sit
 * at the depth of the logo's ink blue (#004AAD) so a row of mixed subjects
 * reads as one family; dark values are lifted to the same perceived weight.
 *
 * Resolution is normalizeSubject-aware: a canonical subject ("Mathématiques"),
 * a raw label ("Chimie NS1", "Matematik"), a course code ("PHYS") or a course
 * object ({ code, subject, name }) all land on the same accent.
 */
import { useMemo } from 'react';
import { normalizeSubject } from '../../../shared/examUtils';
import { lightColors, darkColors, useColorScheme, type ColorScheme } from './theme';

export type SubjectAccentKey =
  | 'math' | 'physics' | 'chemistry' | 'svt' | 'history' | 'french'
  | 'languages' | 'economics' | 'philosophy' | 'informatics' | 'kreyol'
  | 'art' | 'health' | 'general';

/** The one token map. `light` on white pages, `dark` on the navy ground. */
export const SUBJECT_ACCENTS: Record<SubjectAccentKey, { light: string; dark: string }> = {
  math:        { light: '#1F5FC4', dark: '#6E9FEC' }, // blue, a step off the brand ink
  physics:     { light: '#6A47C2', dark: '#A58BEB' }, // violet
  chemistry:   { light: '#0B7F66', dark: '#3AAE8E' }, // emerald
  svt:         { light: '#3A7F2A', dark: '#6DB257' }, // leaf green
  history:     { light: '#946327', dark: '#C3965A' }, // bronze
  french:      { light: '#9B2D4C', dark: '#E07D99' }, // burgundy
  languages:   { light: '#11777F', dark: '#45AEB8' }, // teal (Anglais, Espagnol)
  economics:   { light: '#A86200', dark: '#D99A3F' }, // amber
  philosophy:  { light: '#5A6A80', dark: '#9AAAC2' }, // slate
  informatics: { light: '#4247B5', dark: '#8F93F0' }, // indigo
  kreyol:      { light: '#8A3C8C', dark: '#D188D3' }, // plum
  art:         { light: '#B0437A', dark: '#E88AB8' }, // rose (Art & Musique)
  health:      { light: '#B0453C', dark: '#EC8A80' }, // brick (Santé)
  general:     { light: '#4C6889', dark: '#8FAACB' }, // steel (Culture générale, multi-subject)
};

/** Canonical subject (normalizeSubject output) → accent. */
const CANONICAL: Record<string, SubjectAccentKey> = {
  'Mathématiques': 'math',
  'Physique': 'physics',
  'Chimie': 'chemistry',
  'SVT': 'svt',
  'Histoire-Géo': 'history',
  'Histoire': 'history',
  'Français': 'french',
  'Anglais': 'languages',
  'Espagnol': 'languages',
  'Économie': 'economics',
  'Philosophie': 'philosophy',
  'Informatique': 'informatics',
  'Kreyòl': 'kreyol',
  'Art & Musique': 'art',
  'Santé': 'health',
  'Culture Générale': 'general',
  'Mixed': 'general',
};

/** Course catalogue codes (utils/subjectMeta SUBJECT_META). */
const CODES: Record<string, SubjectAccentKey> = {
  MATH: 'math', PHYS: 'physics', CHEM: 'chemistry', SVT: 'svt', HIST: 'history',
  FR: 'french', EN: 'languages', ES: 'languages', ECON: 'economics', PHILO: 'philosophy',
  INFO: 'informatics', KR: 'kreyol', HT: 'kreyol',
};

/** Free-text hints, French and Kreyòl, checked in order (Espagnol before "langue"). */
const HINTS: Array<[RegExp, SubjectAccentKey]> = [
  [/math|matematik|alg[eè]bre|g[ée]om[ée]trie/i, 'math'],
  [/physique|fizik/i, 'physics'],
  [/chimie|chimi/i, 'chemistry'],
  [/\bsvt\b|biolog|science.*vie|syans.*lavi/i, 'svt'],
  [/[ée]cono|ekono/i, 'economics'],
  [/histoire|istwa|g[ée]ograph|jewograf/i, 'history'],
  [/philo|filozofi|[ée]thique/i, 'philosophy'],
  [/krey[òo]l/i, 'kreyol'],
  [/fran[çc]ais|franse|litt[ée]rature/i, 'french'],
  [/espagnol|pany[òo]l|spanish|anglais|\bangle\b|english|langue/i, 'languages'],
  [/informatique|enf[òo]matik|computer/i, 'informatics'],
  [/\bart\b|musique|mizik/i, 'art'],
  [/sant[ée]|infirmi/i, 'health'],
  [/culture g[ée]n[ée]rale|connaissances g[ée]n[ée]rales|toutes mati[eè]res/i, 'general'],
];

function keyOfString(raw: string): SubjectAccentKey | null {
  const s = raw.trim();
  if (!s) return null;
  if (CANONICAL[s]) return CANONICAL[s];
  const code = CODES[s.toUpperCase()];
  if (code) return code;
  const canon = normalizeSubject(s);
  if (CANONICAL[canon]) return CANONICAL[canon];
  for (const [re, k] of HINTS) if (re.test(s)) return k;
  return null;
}

/**
 * Which accent a subject gets, or null when it is unknown (callers then fall
 * back to the brand ink blue). Accepts a string or a course-like object.
 */
export function subjectAccentKey(subject: unknown): SubjectAccentKey | null {
  if (subject == null) return null;
  if (typeof subject === 'string') return keyOfString(subject);
  if (typeof subject === 'object') {
    const o = subject as { code?: unknown; subject?: unknown; name?: unknown };
    for (const v of [o.code, o.subject, o.name]) {
      if (typeof v === 'string') {
        const k = keyOfString(v);
        if (k) return k;
      }
    }
  }
  return null;
}

/** The accent colour for a subject in a theme; brand azure when unknown. */
export function subjectAccent(subject: unknown, scheme: ColorScheme = 'light'): string {
  const k = subjectAccentKey(subject);
  if (!k) return scheme === 'dark' ? darkColors.azure : lightColors.azure;
  return SUBJECT_ACCENTS[k][scheme];
}

/** Themed hook form of `subjectAccent`. */
export function useSubjectAccent(subject: unknown): string {
  const scheme = useColorScheme();
  return useMemo(() => subjectAccent(subject, scheme), [subject, scheme]);
}

/** Themed resolver, for lists that tint many rows in one render. */
export function useSubjectAccentFn(): (subject: unknown) => string {
  const scheme = useColorScheme();
  return useMemo(() => (subject: unknown) => subjectAccent(subject, scheme), [scheme]);
}
