/**
 * Near-blank lesson stills (P4-R3): a YouTube still whose board is almost
 * empty (data/lessonStillBlank, from an ink scan). LessonStill skips these and
 * draws the pastel cover; courseStills never picks one as a course fallback.
 */
import { BLANK_STILL_IDS } from '../data/lessonStillBlank';

const YT_ID = /i\.ytimg\.com\/vi(?:_webp)?\/([^/]+)\/([^/.]+)/;

/** A still whose board is near-blank. maxres* frames are hand-picked covers, never blank. Pure. */
export function isBlankStill(uri: string | null | undefined): boolean {
  const m = String(uri ?? '').match(YT_ID);
  if (!m) return false;
  if (/^maxres/.test(m[2])) return false;
  return BLANK_STILL_IDS.has(m[1]);
}

/** The candidates worth trying: near-blank boards dropped. Pure. */
export function usableStills(uris: readonly (string | null | undefined)[] | null | undefined): string[] {
  return (uris ?? []).filter((u): u is string => !!u && !isBlankStill(u));
}
