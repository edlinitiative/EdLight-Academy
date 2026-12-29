/**
 * The finish moment's entrance (SessionResult, design pass 2026-12-28): four
 * beats (header, score + track, what moved, next step), each a short opacity
 * + 8pt rise, 70 ms apart, the whole sequence done in under half a second.
 * Reduce Motion: no beats at all, everything is simply there.
 */
export type FinishBeat = { delay: number; duration: number };

export const FINISH_STEP_MS = 70;
export const FINISH_DURATION_MS = 260;
export const FINISH_BEATS = 4;

export function finishBeats(reduceMotion: boolean): FinishBeat[] {
  if (reduceMotion) return [];
  return Array.from({ length: FINISH_BEATS }, (_, i) => ({ delay: i * FINISH_STEP_MS, duration: FINISH_DURATION_MS }));
}

/** When the last beat lands (ms): the sequence must stay short. */
export function finishTotalMs(beats: FinishBeat[]): number {
  return beats.reduce((m, b) => Math.max(m, b.delay + b.duration), 0);
}
