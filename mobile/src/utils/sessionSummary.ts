/**
 * The end of a practice run (daily, diagnostic, "3 de plus", mistakes, or any
 * guest paper), computed on the phone so it works signed out and offline:
 * the score, the track, what moved in the skill model ("Électricité 32 → 45 %")
 * and the two weakest skills of the run. Pure: the take screen passes the
 * graded rows and the skill maps from before and after the run.
 */
import { skillIdsFor, skillPct, type SkillMap } from './skills';

export type TrackMark = 'c' | 'w' | '';

/** Grader status → track mark (right / wrong / not checked). */
export function markOfStatus(status: unknown): TrackMark {
  if (status === 'correct' || status === 'scaffold-complete') return 'c';
  if (status === 'incorrect' || status === 'partial') return 'w';
  return '';
}

export type SessionMove = { skillId: string; label: string; from: number | null; to: number };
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
};

export type SessionRow = { index: number; correct: boolean; subject: string; chapters: string[] };

/** The one skill a row counts for: its first chapter, else its subject. */
export function primarySkillId(row: Pick<SessionRow, 'chapters' | 'subject'>): string {
  return skillIdsFor({ chapters: row.chapters, subject: row.subject })[0] ?? '';
}

export function summarizeSession({ statuses, rows, before, after, labelOf }: {
  statuses: Array<string | undefined>;
  rows: SessionRow[];
  before: SkillMap;
  after: SkillMap;
  /** Display name of a skill id ("Électricité", else the subject). */
  labelOf: (skillId: string, row: SessionRow) => string;
}): SessionSummary {
  const marks = statuses.map(markOfStatus);
  const correct = marks.filter((m) => m === 'c').length;
  const missed = marks.filter((m) => m === 'w').length;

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

  return { correct, total: statuses.length, marks, moves, weak, missed, statuses: statuses.map((s) => String(s ?? '')) };
}
