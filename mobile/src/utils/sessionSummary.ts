/**
 * The end of a practice run (daily, diagnostic, "3 de plus", mistakes, or any
 * guest paper), computed on the phone so it works signed out and offline:
 * the score, the track, what moved in the skill model ("Électricité 32 → 45 %")
 * and the two weakest skills of the run. Pure: the take screen passes the
 * graded rows and the skill maps from before and after the run.
 *
 * R6 (2026-12-28) adds what the result screen needs to reward and to carry
 * the student into tomorrow (SessionResult renders them; all optional):
 *
 *   mastered    chapters that became "Maîtrisé" during this run
 *   estimate20  "≈ 13/20" on a mixed set of 10+ questions (daily, diagnostic,
 *               a paper): right answers over all questions, on 20
 *   tomorrow    "Demain : Physique · 3 erreurs" (tomorrowLine): tomorrow's
 *               plan item and the mistakes due by the end of tomorrow
 *   comeback    the run was the short "On reprend" set (back after missed days)
 */
import { skillIdsFor, skillPct, skillState, isSubjectSkillId, type SkillMap } from './skills';
import { isDue, type ReviewMap } from './review';

/** Right, wrong, partly right (R24: amber, never red), not checked. */
export type TrackMark = 'c' | 'w' | 'p' | '';

/** Grader status → track mark (right / wrong / partly right / not checked). */
export function markOfStatus(status: unknown): TrackMark {
  if (status === 'correct' || status === 'scaffold-complete') return 'c';
  if (status === 'incorrect') return 'w';
  if (status === 'partial') return 'p';
  return '';
}

export type SessionMove = { skillId: string; label: string; from: number | null; to: number };
export type SessionMastered = { skillId: string; label: string };
/**
 * "Demain : <subject> · N erreurs". `kind` is tomorrow's plan item
 * (practice / mock / bacBlanc / rest), null when no plan is known; `subject`
 * its subject when it has one; `reviews` the mistakes due by the end of
 * tomorrow (0 = say nothing about mistakes).
 */
export type SessionTomorrow = { kind: 'practice' | 'mock' | 'bacBlanc' | 'rest' | null; subject?: string; reviews: number };
export type SessionWeak = { skillId: string; label: string; correct: number; total: number };
export type SessionSummary = {
  correct: number;
  total: number;
  /** One mark per question, in order. */
  marks: TrackMark[];
  /** Up to 2 skills, the most practised first. */
  moves: SessionMove[];
  /** Up to 2 skills with a miss, the weakest first. */
  weak: SessionWeak[];
  missed: number;
  /** Grader statuses by question, for "3 de plus sur mes erreurs" without a stored result. */
  statuses: string[];
  /** Chapters that just became "Maîtrisé" (chapter skills only), in row order. Always set by summarizeSession. */
  mastered?: SessionMastered[];
  /** "≈ n/20": mixed sets of ESTIMATE_MIN_QUESTIONS+ questions only. */
  estimate20?: number;
  /** Set by the take screen from tomorrowLine. */
  tomorrow?: SessionTomorrow;
  /** The run was the short "On reprend" set. */
  comeback?: boolean;
};

/** Fewest questions for the "≈ n/20" estimate. */
export const ESTIMATE_MIN_QUESTIONS = 10;

/** Right answers over all questions, on 20, rounded; null under ESTIMATE_MIN_QUESTIONS. */
export function estimateOn20(correct: number, total: number): number | null {
  if (!(total >= ESTIMATE_MIN_QUESTIONS)) return null;
  return Math.round((Math.max(0, Math.min(correct, total)) / total) * 20);
}

/** Where ExamTake finds tomorrow's plan item (written by hooks/useStudyCalendar). */
export const planNextKey = (uid: string | null | undefined) => `edlight:plan-next:${uid || 'guest'}`;

/** End of the local day after `now` (23:59:59.999 tomorrow). */
function endOfTomorrow(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime() - 1;
}

/**
 * The "Demain" line: tomorrow's plan item (null when none is stored) and the
 * mistakes due by the end of tomorrow. Null when there is nothing true to say.
 */
export function tomorrowLine({ next, review, now = Date.now() }: {
  next: { kind?: string; subject?: string } | null | undefined;
  review: ReviewMap | null | undefined;
  now?: number;
}): SessionTomorrow | null {
  const end = endOfTomorrow(now);
  const reviews = Object.values(review ?? {}).filter((e) => isDue(e, end)).length;
  const kinds = ['practice', 'mock', 'bacBlanc', 'rest'] as const;
  const kind = next && (kinds as readonly string[]).includes(String(next.kind)) ? (next.kind as SessionTomorrow['kind']) : null;
  if (!kind && !reviews) return null;
  return { kind, ...(kind && kind !== 'rest' && next?.subject ? { subject: next.subject } : {}), reviews };
}

/** Chapter skills of `ids` that are "Maîtrisé" after the run and were not before. */
export function newlyMastered(ids: string[], before: SkillMap, after: SkillMap, now: number = Date.now()): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!id || isSubjectSkillId(id) || out.includes(id)) continue;
    if (skillState(after[id], now, id) === 'mastered' && skillState(before[id], now, id) !== 'mastered') out.push(id);
  }
  return out;
}

export type SessionRow = { index: number; correct: boolean; subject: string; chapters: string[] };

/** The one skill a row counts for: its first chapter, else its subject. */
export function primarySkillId(row: Pick<SessionRow, 'chapters' | 'subject'>): string {
  return skillIdsFor({ chapters: row.chapters, subject: row.subject })[0] ?? '';
}

export function summarizeSession({ statuses, rows, before, after, labelOf, mixed = false, comeback = false, now = Date.now() }: {
  statuses: Array<string | undefined>;
  rows: SessionRow[];
  before: SkillMap;
  after: SkillMap;
  /** Display name of a skill id ("Électricité", else the subject). */
  labelOf: (skillId: string, row: SessionRow) => string;
  /** A mixed set (daily, diagnostic, a paper): enables "≈ n/20". */
  mixed?: boolean;
  /** The run was the short "On reprend" set. */
  comeback?: boolean;
  now?: number;
}): SessionSummary {
  const marks = statuses.map(markOfStatus);
  const correct = marks.filter((m) => m === 'c').length;
  const missed = marks.filter((m) => m === 'w' || m === 'p').length;

  const groups = new Map<string, { row: SessionRow; n: number; ok: number }>();
  for (const r of rows) {
    const id = primarySkillId(r);
    if (!id) continue;
    const g = groups.get(id) ?? { row: r, n: 0, ok: 0 };
    g.n += 1;
    if (r.correct) g.ok += 1;
    groups.set(id, g);
  }
  const entries = Array.from(groups.entries());

  const moves: SessionMove[] = entries
    .map(([id, g]) => {
      const was = before[id];
      const now = after[id];
      return { id, g, from: was && was.n ? skillPct(was) : null, to: skillPct(now) };
    })
    .filter((m) => after[m.id] && after[m.id]!.n > 0)
    .sort((a, b) => b.g.n - a.g.n || Math.abs(b.to - (b.from ?? b.to)) - Math.abs(a.to - (a.from ?? a.to)))
    .slice(0, 2)
    .map((m) => ({ skillId: m.id, label: labelOf(m.id, m.g.row), from: m.from, to: m.to }));

  const weak: SessionWeak[] = entries
    .filter(([, g]) => g.ok < g.n)
    .sort(([, a], [, b]) => a.ok / a.n - b.ok / b.n || b.n - a.n)
    .slice(0, 2)
    .map(([id, g]) => ({ skillId: id, label: labelOf(id, g.row), correct: g.ok, total: g.n }));

  const rowOfChapter = new Map<string, SessionRow>();
  for (const r of rows) for (const ch of r.chapters ?? []) if (ch && !rowOfChapter.has(ch)) rowOfChapter.set(ch, r);
  const mastered: SessionMastered[] = newlyMastered(Array.from(rowOfChapter.keys()), before, after, now)
    .map((id) => ({ skillId: id, label: labelOf(id, rowOfChapter.get(id)!) }));

  const est = mixed ? estimateOn20(correct, statuses.length) : null;
  return {
    correct, total: statuses.length, marks, moves, weak, missed, statuses: statuses.map((s) => String(s ?? '')),
    mastered,
    ...(est != null ? { estimate20: est } : {}),
    ...(comeback ? { comeback: true } : {}),
  };
}
