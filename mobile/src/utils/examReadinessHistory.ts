/**
 * Readiness over time (Ted, 2026-12-28: "an analysis page that shows the
 * readiness over time, broken down by subjects").
 *
 * Reconstructed from the student's dated submissions with the SAME formula as
 * today's readiness (buildPreparation): each point is the readiness computed
 * from every paper submitted up to that moment. So the last point is exactly
 * the current %. Points sit after each attempt while there are few (≤ 12),
 * otherwise at the end of each week (Sunday 23:59) that has an attempt.
 * A paper without a date counts from the start (it is in every point).
 */
import { buildPreparation, type ScopeExam, type ScopeParams } from './examReadiness';

export type HistoryPoint = { t: number; value: number };
export type ReadinessHistory = {
  overall: HistoryPoint[];
  /** Only subjects that have at least one scored paper. */
  bySubject: Record<string, HistoryPoint[]>;
};

type Inputs = ScopeParams & {
  exam: ScopeExam;
  results: any[];
  index: any[];
  subjects?: string[];
  coefficients?: Record<string, number>;
  normalize: (raw: string) => string;
};

export const timeOf = (r: any): number => {
  const v = Number(r?.submitted_at_ms ?? r?.submittedAtMs ?? r?.ts ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** End of the week (Sunday 23:59:59.999, local) containing `t`. */
export function endOfWeek(t: number): number {
  const d = new Date(t);
  const dow = (d.getDay() + 6) % 7; // Monday 0 … Sunday 6
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (6 - dow), 23, 59, 59, 999);
  return end.getTime();
}

const MAX_PER_ATTEMPT = 12;

/** The moments a point is computed at, ascending and unique. */
export function historyCutoffs(results: any[]): number[] {
  const times = Array.from(new Set((results || []).map(timeOf).filter((t) => t > 0))).sort((a, b) => a - b);
  if (times.length <= MAX_PER_ATTEMPT) return times;
  const weeks = Array.from(new Set(times.map(endOfWeek))).sort((a, b) => a - b);
  // The last point sits at the last attempt, not in the future.
  weeks[weeks.length - 1] = times[times.length - 1];
  return weeks;
}

export function buildReadinessHistory(input: Inputs): ReadinessHistory {
  const cutoffs = historyCutoffs(input.results);
  const overall: HistoryPoint[] = [];
  const bySubject: Record<string, HistoryPoint[]> = {};
  for (const c of cutoffs) {
    const upTo = (input.results || []).filter((r) => timeOf(r) <= c);
    const p = buildPreparation({ ...input, results: upTo });
    if (p.overall != null) overall.push({ t: c, value: p.overall });
    for (const row of p.rows) {
      if (row.pct == null) continue;
      (bySubject[row.subject] ??= []).push({ t: c, value: row.pct });
    }
  }
  return { overall, bySubject };
}

/** Value of a series at time `t` (the last point at or before it), else null. */
export function valueAt(series: HistoryPoint[], t: number): number | null {
  let v: number | null = null;
  for (const p of series) { if (p.t <= t) v = p.value; else break; }
  return v;
}

/** Change over the last `days` (current − value then); null without both ends. */
export function trendOver(series: HistoryPoint[], days = 30, now = Date.now()): number | null {
  if (series.length === 0) return null;
  const then = valueAt(series, now - days * 86_400_000);
  const current = valueAt(series, now) ?? series[series.length - 1].value;
  if (then == null) return null;
  return current - then;
}
