/**
 * Poster frame for each lesson video, picked by eye (2026-12) from YouTube's
 * thumbnail (maxresdefault) and its three stills (sd1–sd3 at ~25/50/75%).
 * Only exceptions are listed: every other video uses maxresdefault. "none"
 * means every frame is covered by the teacher's tablet menu, so the player
 * shows the subject artwork instead.
 */
export type PosterFrame = 'sd1' | 'sd2' | 'sd3' | 'none';

export const POSTER_FRAME: Record<string, PosterFrame> = {
  "3fRsbT8g6Os": 'sd1',
  "4IDBpPt0DMQ": 'none',
  "5Y5825cB-sA": 'sd3',
  "AOSqnPS1XN0": 'sd3',
  "Cm5K2cUSZ5Q": 'none',
  "DLkqGgwDq_I": 'sd1',
  "DvHFTd0x8ng": 'sd3',
  "FoILoav0CX0": 'sd1',
  "WYh0gGdcK5A": 'sd1',
  "ZN3HKcP0j8U": 'sd1',
  "_mX7_Qj0AW0": 'sd3',
  "bgWDLTQpFmU": 'sd1',
  "gB7ULFTzIBU": 'sd3',
  "gGqb9Olbjtg": 'sd3',
  "kll66UyNnJU": 'sd1',
  "nQFngrYPKMo": 'sd1',
  "sPPJXZcghjo": 'sd1',
  "t45wca8376w": 'sd1',
  "wXx_Wonpuis": 'sd3',
  "yYjoNiyHEgQ": 'sd3',
  "zE69XD4-ze8": 'sd3',
};

/** The poster URL for a YouTube id, or null when no frame is good enough. */
export function posterUrl(id?: string | null): string | null {
  if (!id) return null;
  const f = POSTER_FRAME[id];
  if (f === 'none') return null;
  return `https://i.ytimg.com/vi/${id}/${f || 'maxresdefault'}.jpg`;
}
