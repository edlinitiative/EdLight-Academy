/**
 * "Top X %" per subject (SPEC-PERCENTILE, 2026-12-28). Pure: no Firebase, no
 * React, so the Vercel cron (api/cron-percentiles) and the app
 * (mobile/src/hooks/usePercentile, services/standingPublisher) share it.
 *
 *   phone  → users/{uid}.examStanding   its own Mon Bac readiness per subject, once a day
 *   cron   → siteStats/percentiles      per group (bac:<série>:<subject>), a histogram of
 *                                       5-point buckets + n, only for groups of ≥ MIN_GROUP
 *   phone  ← reads the histogram and places its own value in it
 *
 * No uid, alias, school or exact value ever reaches the aggregate. Owner
 * decision (Ted, 2026-12-28): it ships dark; until a group reaches 50 eligible
 * students the student sees only their own progress ("+6 pts en 30 j") when it
 * is true, else nothing. Never a rank number, never "bottom", never > 50 %.
 */
import { TRACK_COEFFICIENTS } from './trackConfig';

/** Bump when the readiness formula changes scale: old app versions then drop out instead of mixing. */
export const STANDING_VERSION = 1;
/** Fewest eligible students for a group to exist in the aggregate (and so to be shown). */
export const MIN_GROUP = 50;
/** Histogram bucket width, in readiness points. */
export const BUCKET = 5;
export const BUCKETS = 100 / BUCKET;
/** Graded answers in the subject before a student counts (the row's `questions`). */
export const MIN_ANSWERS = 20;
/** The newest of those answers must be this recent. */
export const ACTIVE_DAYS = 30;
/** A standing older than this is ignored by the cron. */
export const STANDING_MAX_AGE_DAYS = 7;
/** An aggregate older than this is not shown. */
export const DOC_MAX_AGE_DAYS = 3;
/** "Top X %" steps; a share is rounded UP to the next one. Nothing past 50. */
export const LADDER = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50] as const;
/** Smallest 30-day gain worth a "+n pts en 30 j" line. */
export const MIN_PROGRESS = 2;
/** The doc id under siteStats. */
export const PERCENTILES_DOC = 'percentiles';

const DAY_MS = 86_400_000;

/** Bac séries a standing may name (PREFAC is not a Bac série). */
export const BAC_TRACKS = ['SMP', 'SVT', 'SES', 'LET', 'ARTS'] as const;
const TRACKS = new Set<string>(BAC_TRACKS);

/** Every subject some série is examined in: a standing naming anything else is dropped. */
const KNOWN_SUBJECTS: Set<string> = new Set(
  BAC_TRACKS.flatMap((t) => Object.keys((TRACK_COEFFICIENTS as Record<string, Record<string, number>>)[t] ?? {})),
);

/**
 * Subjects whose papers are mostly common to every série (catalog `ALL`): they
 * may fall back to a pooled group when the série's is too small. Maths,
 * Physique, Chimie, SVT, Économie, Art & Musique are never pooled (different
 * syllabus and coefficient per série).
 */
export const POOLABLE_SUBJECTS: ReadonlySet<string> = new Set([
  'Anglais', 'Espagnol', 'Philosophie', 'Histoire-Géo', 'Kreyòl', 'Informatique',
]);

export type SubjectStanding = { pct: number; q: number; lastAt: number };
export type ExamStanding = {
  v: number;
  exam: 'bac';
  track: string;
  /** The phone's local day of the publish (once per day). */
  dayKey: string;
  updatedAtMs: number;
  subjects: Record<string, SubjectStanding>;
};
export type PercentileGroup = { n: number; hist: number[] };
export type PercentilesDoc = {
  v: number;
  generatedAtMs: number;
  windowDays: number;
  minN: number;
  groups: Record<string, PercentileGroup>;
};

export const groupKey = (track: string, subject: string) => `bac:${track}:${subject}`;
export const pooledKey = (subject: string) => `bac:*:${subject}`;

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** 0–100, or null when not a number at all (a tampered 140 counts as 100, "abc" is dropped). */
export function clampPct(x: unknown): number | null {
  if (!finite(x)) return null;
  return Math.min(100, Math.max(0, x));
}

/** The bucket a readiness % falls in (100 shares the top bucket). */
export function bucketOf(pct: number): number {
  return Math.min(BUCKETS - 1, Math.max(0, Math.floor(pct / BUCKET)));
}

export function histogramOf(values: number[]): number[] {
  const hist = new Array<number>(BUCKETS).fill(0);
  for (const v of values) {
    const c = clampPct(v);
    if (c != null) hist[bucketOf(c)] += 1;
  }
  return hist;
}

/** Group keys a subject of a série contributes to: its série group, plus the pooled one when poolable. */
export function groupKeysFor(track: string, subject: string): string[] {
  const keys = [groupKey(track, subject)];
  if (POOLABLE_SUBJECTS.has(subject)) keys.push(pooledKey(subject));
  return keys;
}

/** Per subject of a standing, the groups it counts in. */
export function groupKeys(standing: Pick<ExamStanding, 'track' | 'subjects'>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const subject of Object.keys(standing?.subjects ?? {})) out[subject] = groupKeysFor(standing.track, subject);
  return out;
}

/** The student's own numbers in a subject are enough to be ranked (≥ 20 answers, newest ≤ 30 days). */
export function ownEligible(s: Partial<SubjectStanding> | null | undefined, now: number): boolean {
  if (!s || clampPct(s.pct) == null) return false;
  if (!finite(s.q) || s.q < MIN_ANSWERS) return false;
  if (!finite(s.lastAt) || s.lastAt <= 0) return false;
  return now - s.lastAt <= ACTIVE_DAYS * DAY_MS;
}

/** A published subject counts in the aggregate: right version, fresh standing, own bar met. */
export function eligible(
  s: Partial<SubjectStanding> | null | undefined,
  standing: { v?: unknown; updatedAtMs?: unknown } | null | undefined,
  now: number,
): boolean {
  if (!standing || standing.v !== STANDING_VERSION) return false;
  if (!finite(standing.updatedAtMs) || now - standing.updatedAtMs > STANDING_MAX_AGE_DAYS * DAY_MS) return false;
  return ownEligible(s, now);
}

/** A standing the cron may read at all (shape, exam, série). */
export function isStanding(x: any): x is ExamStanding {
  return !!x && typeof x === 'object' && x.exam === 'bac' && TRACKS.has(x.track)
    && !!x.subjects && typeof x.subjects === 'object' && !Array.isArray(x.subjects);
}

/**
 * The aggregate's groups from every opted-in standing (the caller drops opted-out
 * students). Each student counts at most once per group; only groups of
 * ≥ MIN_GROUP are returned.
 */
export function buildPercentiles(standings: unknown[], now: number, minN: number = MIN_GROUP): { groups: Record<string, PercentileGroup> } {
  const values = new Map<string, number[]>();
  for (const raw of standings) {
    if (!isStanding(raw)) continue;
    for (const [subject, s] of Object.entries(raw.subjects)) {
      if (!KNOWN_SUBJECTS.has(subject) || !eligible(s, raw, now)) continue;
      const pct = clampPct(s.pct) as number;
      for (const key of groupKeysFor(raw.track, subject)) {
        const list = values.get(key) ?? [];
        list.push(pct);
        values.set(key, list);
      }
    }
  }
  const groups: Record<string, PercentileGroup> = {};
  for (const [key, list] of values) {
    if (list.length >= minN) groups[key] = { n: list.length, hist: histogramOf(list) };
  }
  return { groups };
}

/** The aggregate document the cron writes. */
export function percentilesDoc(standings: unknown[], now: number): PercentilesDoc {
  return { v: STANDING_VERSION, generatedAtMs: now, windowDays: ACTIVE_DAYS, minN: MIN_GROUP, ...buildPercentiles(standings, now) };
}

/** Share of the group ahead of `pct`, in %: everyone in a higher bucket plus half of its own bucket. */
export function topPercent(hist: number[], n: number, pct: number): number | null {
  const c = clampPct(pct);
  if (c == null || !Array.isArray(hist) || !(n > 0)) return null;
  const b = bucketOf(c);
  let above = 0;
  for (let i = b + 1; i < hist.length; i += 1) above += Number(hist[i]) || 0;
  const own = Number(hist[b]) || 0;
  return ((above + own / 2) / n) * 100;
}

/** "Top X %" step: rounded UP to the ladder (7 → 10), null past 50. */
export function ladderStep(top: number | null): number | null {
  if (top == null || !Number.isFinite(top)) return null;
  for (const step of LADDER) if (top <= step + 1e-9) return step;
  return null;
}

export type PercentileView =
  | { kind: 'top'; step: number; n: number; pooled: boolean }
  | { kind: 'progress'; points: number }
  | null;

/**
 * What a student sees for one subject. The rank needs: a fresh aggregate, the
 * student opted in, their own numbers eligible, a group of ≥ MIN_GROUP (série
 * first, pooled for the common subjects) and a share of 50 % or better.
 * Otherwise, their own 30-day gain when it is ≥ 2 points, else nothing.
 */
export function percentileView({
  doc, own, track, subject, trend30, optedIn, signedIn = true, now = Date.now(),
}: {
  doc: PercentilesDoc | null | undefined;
  own: Partial<SubjectStanding> | null | undefined;
  track: string | null | undefined;
  subject: string;
  trend30: number | null | undefined;
  optedIn: boolean;
  signedIn?: boolean;
  now?: number;
}): PercentileView {
  if (!signedIn) return null;
  const top = (() => {
    if (!optedIn || !doc || doc.v !== STANDING_VERSION || !track || !TRACKS.has(track)) return null;
    if (!finite(doc.generatedAtMs) || now - doc.generatedAtMs > DOC_MAX_AGE_DAYS * DAY_MS) return null;
    if (!ownEligible(own, now)) return null;
    const minN = Math.max(MIN_GROUP, Number(doc.minN) || 0);
    const usable = (g: PercentileGroup | undefined) => !!g && Number(g.n) >= minN && Array.isArray(g.hist);
    let g = doc.groups?.[groupKey(track, subject)];
    let pooled = false;
    if (!usable(g) && POOLABLE_SUBJECTS.has(subject)) { g = doc.groups?.[pooledKey(subject)]; pooled = true; }
    if (!usable(g)) return null;
    const step = ladderStep(topPercent(g!.hist, g!.n, own!.pct as number));
    return step == null ? null : { kind: 'top' as const, step, n: g!.n, pooled };
  })();
  if (top) return top;
  const points = finite(trend30) ? Math.round(trend30) : 0;
  return points >= MIN_PROGRESS ? { kind: 'progress', points } : null;
}

export type PercentileLabel = { value: string; meta: string; spoken: string };

/** The row's words (FR / HT). Population named as it is: EdLight students, never "en Haïti". */
export function percentileLabel(view: PercentileView, { track, ht = false }: { track: string | null | undefined; ht?: boolean }): PercentileLabel | null {
  if (!view) return null;
  if (view.kind === 'progress') {
    const value = ht ? `+${view.points} pwen nan 30 j` : `+${view.points} pts en 30 j`;
    const spoken = ht ? `${view.points} pwen an plis nan 30 jou` : `${view.points} points de plus en 30 jours`;
    return { value, meta: '', spoken };
  }
  const value = `Top ${view.step} %`;
  const meta = view.pooled
    ? (ht ? `pami ${view.n} elèv Tèminal` : `parmi ${view.n} élèves de Terminale`)
    : (ht ? `pami ${view.n} elèv ${track ?? ''}` : `parmi ${view.n} élèves ${track ?? ''}`).trim();
  const spoken = ht ? `${value} ${meta} sou EdLight Academy` : `${value} ${meta} sur EdLight Academy`;
  return { value, meta, spoken };
}

/**
 * The standing a phone publishes from its Mon Bac readiness rows (the
 * subjects it has a % in, ≤ the série's subjects). Null when there is
 * nothing to publish.
 */
export function buildStanding({
  track, rows, now, dayKey,
}: {
  track: string;
  rows: Array<{ subject: string; pct: number | null; questions: number; lastAt?: number }>;
  now: number;
  dayKey: string;
}): ExamStanding | null {
  if (!TRACKS.has(track)) return null;
  const subjects: Record<string, SubjectStanding> = {};
  for (const r of rows ?? []) {
    const pct = clampPct(r?.pct);
    if (pct == null || !KNOWN_SUBJECTS.has(r.subject)) continue;
    subjects[r.subject] = { pct: Math.round(pct), q: Math.max(0, Math.round(Number(r.questions) || 0)), lastAt: Math.max(0, Number(r.lastAt) || 0) };
  }
  if (Object.keys(subjects).length === 0) return null;
  return { v: STANDING_VERSION, exam: 'bac', track, dayKey, updatedAtMs: now, subjects };
}
