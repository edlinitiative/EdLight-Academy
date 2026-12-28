/**
 * Flag lookup for the trivia: emoji → ISO 3166-1 alpha-2 → bundled SVG.
 * Pure, no React (the <Flag> component lives in components/games/Flag.tsx).
 */
import { FLAG_SVGS } from './flagSvgs';

const RI_A = 0x1f1e6; // REGIONAL INDICATOR SYMBOL LETTER A
const RI_Z = 0x1f1ff;

/** "🇭🇹" → "HT". Null when the string is not exactly two regional indicators. */
export function isoFromFlagEmoji(emoji: string | null | undefined): string | null {
  if (!emoji) return null;
  const letters = [...emoji.trim()]
    .map((c) => c.codePointAt(0) ?? 0)
    .map((cp) => (cp >= RI_A && cp <= RI_Z ? String.fromCharCode(cp - RI_A + 65) : null));
  if (letters.length !== 2 || letters.some((l) => l == null)) return null;
  return letters.join('');
}

/** The bundled 3:2 SVG markup for an ISO code, or null when we have none. */
export function flagSvgFor(code: string | null | undefined): string | null {
  if (!code) return null;
  return FLAG_SVGS[code.toUpperCase()] ?? null;
}
