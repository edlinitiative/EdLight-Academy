/**
 * One percent format app-wide (R24): French typography, the number then a
 * narrow no-break space (U+202F) then "%": "56 %". The space never breaks a
 * line between the number and the sign. Screen readers get the spoken form
 * from the callers ("56 pour cent"), not this string.
 */
export const NNBSP = ' ';
/** The unit as it follows a number: " %" with the narrow no-break space. */
export const PERCENT_UNIT = `${NNBSP}%`;

/** 56 → "56 %"; a non-integer is rounded; null/NaN → the fallback ("—"). */
export function formatPercent(value: number | null | undefined, fallback = '—'): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return `${Math.round(value)}${PERCENT_UNIT}`;
}

/** "51 → 54 %": one sign after the second number, as the hero shows a change. */
export function formatPercentChange(from: number, to: number): string {
  return `${Math.round(from)} → ${formatPercent(to)}`;
}

/** A unit/suffix that means percent (" %", "%", " %") → PERCENT_UNIT; anything else unchanged. */
export function normalizePercentUnit<T extends string | undefined>(unit: T): T {
  if (unit != null && /^[\s  ]*%$/.test(unit)) return PERCENT_UNIT as T;
  return unit;
}
