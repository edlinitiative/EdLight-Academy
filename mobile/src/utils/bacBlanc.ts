/**
 * Bac blanc (Mon Bac phase 2, SPEC-BACBLANC): one official paper per subject
 * of the student's série, each sat as its own timed sitting inside a 7-day
 * window, then one report. Pure logic, no React, no storage
 * (services/bacBlancStore keeps the sessions, hooks/useBacBlanc composes).
 *
 *   composeBacBlanc   the papers a new Bac blanc holds (newest unseen timed
 *                     paper per coefficient subject; no paper = `missing`)
 *   clockOf           wall-clock time left of a running paper
 *   snapshotOf        the per-question marks kept on the session at hand-in
 *   refreshSnapshot   copy AI grades that landed since (same attempt only)
 *   paperScore        what was really marked → note /20 + coverage (§3)
 *   sessionStatus     open / closed
 *   bacBlancReport    rows, moyenne + gate, deltas, chapters to rework
 *   bacBlancView      the one view model the screens render (§7)
 *   mergeSessions     two devices → one list (newest per paper wins)
 *
 * Honest marking (OWNER DECISION, Ted 2026-12-28): what the AI grader marked
 * COUNTS in the /20, and the view says how many points it marked
 * (`aiPoints`, "dont x pts corrigés par IA"). A subject shows a /20 only when
 * at least half its points were marked; the moyenne keeps the Mon Bac gate
 * (≥ 3 subjects, ≥ 60 % of the coefficients).
 */
import { compareSubjects, type Coefficients } from '../components/courses/subjectOrder';
import { normalizeSubject } from './examUtils';
import { entryYear, EXCLUDED_MIN_COEF, ESTIMATE_MIN_SUBJECTS, ESTIMATE_MIN_COEF_SHARE } from './monBac';
import { BAC_BLANC_WINDOW_DAYS, bacBlancMeta } from './studyCalendar';

type T = (fr: string, ht: string) => string;
const FR: T = (fr) => fr;

export { BAC_BLANC_WINDOW_DAYS };
/** A subject shows a /20 only when this share of its points was marked. */
export const BAC_BLANC_MIN_COVERAGE = 0.5;
/** Written items still waiting for the AI grader keep a paper "en cours de correction" this long. */
export const PENDING_GRACE_MS = 24 * 3_600_000;
/** Answers saved this long after the deadline are ignored (a background flush racing the clock). */
export const DEADLINE_GRACE_MS = 5_000;
/** Sessions kept (local and account copy). */
export const SESSIONS_KEPT = 6;
/** The report's "À retravailler": at most this many chapters. */
export const FOCUS_MAX = 3;
/** A chapter qualifies with this many missed questions… */
export const FOCUS_MIN_QUESTIONS = 2;
/** …or this many points lost. */
export const FOCUS_MIN_LOST = 4;
const DAY = 86_400_000;

// ── Types ────────────────────────────────────────────────────────────────────

/** ExamTake's route param in Bac blanc mode. */
export type BacBlancTakeParam = { sessionId: string; subject: string };

export type ComposedPaper = {
  subject: string;
  examId: string;
  year: number | null;
  /** null = sans chrono (the paper has no duration). */
  minutes: number | null;
  /** 100 when the barème is the usual 100, else null (choice groups inflate other totals). */
  points: number | null;
  coef: number;
};
export type MissingSubject = { subject: string; coef: number; reason: 'no_paper' };
export type Composition = { papers: ComposedPaper[]; missing: MissingSubject[] };

/** One question's mark, as kept on the session (examResults can be overwritten by a retake). */
export type ItemMark = {
  status: string;
  awarded: number;
  maxPoints: number;
  /** Sent to the AI grader at hand-in (written item held `ungraded`). */
  ai?: true;
  /** Chapter ids (data/questionChapters), for "À retravailler". */
  chapters?: string[];
};
export type PaperSnapshot = {
  /** = the result doc's `submitted_at_ms` (the regrade refresh matches on it). */
  submittedAtMs: number;
  items: ItemMark[];
};

export type SessionPaper = ComposedPaper & {
  startedAtMs?: number;
  /** startedAtMs + minutes; null for an untimed paper. */
  deadlineMs?: number | null;
  handedInAtMs?: number;
  /** Handed in by the clock (deadline passed). */
  autoHandIn?: boolean;
  abandonedAtMs?: number;
  snapshot?: PaperSnapshot;
  /** Per paper, for the two-device merge. */
  updatedAtMs: number;
};

export type BacBlancSession = {
  id: string;
  /** The série the session was composed for (kept if the filière changes). */
  track: string;
  createdAtMs: number;
  windowEndsMs: number;
  papers: SessionPaper[];
  missing: MissingSubject[];
  closedAtMs?: number;
  /** The closed session's moyenne (/20, integer) when the gate passed. */
  moyenne?: number | null;
  /** The 3 chapters were written to the daily's focus. */
  focusWritten?: boolean;
  updatedAtMs: number;
};

// ── Composition ──────────────────────────────────────────────────────────────

const idOf = (e: any) => String(e?.exam_id ?? e?.id ?? '');
const minutesOf = (e: any): number | null => { const m = Number(e?.duration_minutes); return Number.isFinite(m) && m > 0 ? m : null; };

/**
 * The papers of a new Bac blanc (SPEC §1): for each coefficient subject of the
 * série, the newest listed paper in scope the student has not seen (no
 * result, no draft, not in an earlier Bac blanc), timed first, then newest
 * (two papers of the same year: a stable id order; the SPEC's "year that
 * covers the most subjects" tie-break can never apply once the newest year
 * wins per subject, so it is not modelled). Every paper seen: the least
 * recently attempted one (timed first). No paper at all: `missing`
 * (Français everywhere, Art & Musique…). Nothing is invented: an untimed
 * paper keeps `minutes: null`.
 */
export function composeBacBlanc({ index, coefficients, inScope, seen, lastSeenAt = {}, normalize = normalizeSubject, nameOf }: {
  index: any[] | null | undefined;
  coefficients: Coefficients;
  /** Mon Bac's scopeFilter(exam): listed, Bac, the série's + ALL papers. */
  inScope: (entry: any) => boolean;
  seen: ReadonlySet<string>;
  /** examId → last attempt (ms), for the every-paper-seen fallback. */
  lastSeenAt?: Record<string, number>;
  normalize?: (raw: string) => string;
  nameOf?: (s: string) => string;
}): Composition {
  const subjects = Object.keys(coefficients ?? {}).filter((s) => (coefficients[s] ?? 0) > 0);
  const bySubject = new Map<string, any[]>();
  for (const e of index ?? []) {
    if (!e || !inScope(e) || !idOf(e)) continue;
    const s = normalize(String(e?.subject ?? ''));
    if (!subjects.includes(s)) continue;
    const list = bySubject.get(s) ?? [];
    list.push(e);
    bySubject.set(s, list);
  }
  const papers: ComposedPaper[] = [];
  const missing: MissingSubject[] = [];
  for (const subject of subjects) {
    const coef = coefficients[subject];
    const list = bySubject.get(subject) ?? [];
    if (!list.length) { missing.push({ subject, coef, reason: 'no_paper' }); continue; }
    const timed = (e: any) => (minutesOf(e) != null ? 1 : 0);
    const unseen = list.filter((e) => !seen.has(idOf(e)));
    const pick = unseen.length
      ? [...unseen].sort((a, b) => timed(b) - timed(a)
        || entryYear(b) - entryYear(a)
        || idOf(a).localeCompare(idOf(b)))[0]
      : [...list].sort((a, b) => timed(b) - timed(a)
        || (lastSeenAt[idOf(a)] ?? 0) - (lastSeenAt[idOf(b)] ?? 0)
        || entryYear(b) - entryYear(a)
        || idOf(a).localeCompare(idOf(b)))[0];
    const year = entryYear(pick);
    papers.push({
      subject, examId: idOf(pick), year: year || null, minutes: minutesOf(pick),
      points: Number(pick?.total_points) === 100 ? 100 : null, coef,
    });
  }
  const order = (a: { subject: string }, b: { subject: string }) => compareSubjects(a.subject, b.subject, coefficients, nameOf);
  return { papers: papers.sort(order), missing: missing.sort(order) };
}

/** A new session from a composition (the window opens now). */
export function newSession({ id, track, composition, now }: { id: string; track: string; composition: Composition; now: number }): BacBlancSession {
  return {
    id, track, createdAtMs: now, windowEndsMs: now + BAC_BLANC_WINDOW_DAYS * DAY,
    papers: composition.papers.map((p) => ({ ...p, updatedAtMs: now })),
    missing: composition.missing.map((m) => ({ ...m })),
    updatedAtMs: now,
  };
}

/** "11 épreuves / 7 jours" (the plan's Bac blanc meta). */
export function compositionMeta(count: number, t: T = FR, sep = ' / '): string {
  return bacBlancMeta(count, t, sep) ?? '';
}

// ── Clock ────────────────────────────────────────────────────────────────────

/** A paper's sitting starts now: the wall-clock deadline is fixed once. */
export function startPaper(p: SessionPaper, now: number): SessionPaper {
  if (p.startedAtMs != null) return p;
  return { ...p, startedAtMs: now, deadlineMs: p.minutes != null ? now + p.minutes * 60_000 : null, updatedAtMs: now };
}

/**
 * Time left from the wall clock (leaving the app, locking the phone or a
 * kill never stop it). Untimed or not started: remainingMs null.
 */
export function clockOf(p: Pick<SessionPaper, 'deadlineMs' | 'startedAtMs'>, now: number): { remainingMs: number | null; expired: boolean } {
  if (p.startedAtMs == null || p.deadlineMs == null) return { remainingMs: null, expired: false };
  const remainingMs = Math.max(0, p.deadlineMs - now);
  return { remainingMs, expired: now >= p.deadlineMs };
}

const isOver = (p: SessionPaper) => p.handedInAtMs != null || p.abandonedAtMs != null;
/** Started, not handed in, not abandoned (an expired timed paper stays running until it is handed in). */
export const isRunning = (p: SessionPaper) => p.startedAtMs != null && !isOver(p);

/** Papers whose deadline passed while away: hand them in now. */
export function expiredPapers(session: BacBlancSession | null | undefined, now: number): SessionPaper[] {
  return (session?.papers ?? []).filter((p) => isRunning(p) && clockOf(p, now).expired);
}

/**
 * A saved draft may be handed in only when it was saved before the deadline
 * (+ a few seconds): answers saved later are ignored. Unknown stamp = accepted.
 */
export function draftBeforeDeadline(draft: { updated_at_ms?: unknown } | null | undefined, deadlineMs: number | null | undefined): boolean {
  if (!draft) return false;
  if (deadlineMs == null) return true;
  const at = Number(draft.updated_at_ms);
  return !Number.isFinite(at) || at <= 0 || at <= deadlineMs + DEADLINE_GRACE_MS;
}

// ── Marks ────────────────────────────────────────────────────────────────────

/**
 * The marks kept on the session at hand-in, from ExamTake's lean results
 * (`{ status, awarded, maxPoints }` per flat question). Written items held
 * `ungraded` are flagged `ai` (they go to the AI grader). A missing barème
 * counts the grader's default 1 point.
 */
export function snapshotOf({ questions, results, submittedAtMs, chaptersOf }: {
  questions: any[];
  results: Array<{ status?: string; awarded?: number; maxPoints?: number } | null | undefined>;
  submittedAtMs: number;
  chaptersOf?: (q: any, index: number) => string[];
}): PaperSnapshot {
  const items: ItemMark[] = questions.map((q, i) => {
    const r = results[i] ?? {};
    const status = String(r?.status ?? 'unanswered');
    const max = Number(r?.maxPoints);
    const maxPoints = Number.isFinite(max) && max > 0 ? max : (Number(q?.points) > 0 ? Number(q.points) : 1);
    const awarded = Math.max(0, Math.min(maxPoints, Number(r?.awarded) || 0));
    const chapters = chaptersOf ? chaptersOf(q, i).filter(Boolean) : [];
    return {
      status, awarded, maxPoints,
      ...(status === 'ungraded' ? { ai: true as const } : {}),
      ...(chapters.length ? { chapters } : {}),
    };
  });
  return { submittedAtMs, items };
}

/**
 * The AI grades that landed since the report was built: when the result doc
 * is still the same attempt (`submitted_at_ms` = the snapshot's), copy its
 * statuses / points (the `ai` flags and chapters stay). A retake (another
 * stamp) changes nothing.
 */
export function refreshSnapshot(snapshot: PaperSnapshot, resultDoc: any): PaperSnapshot {
  if (!resultDoc || Number(resultDoc.submitted_at_ms) !== snapshot.submittedAtMs) return snapshot;
  const results: any[] = Array.isArray(resultDoc.results) ? resultDoc.results : [];
  if (results.length !== snapshot.items.length) return snapshot;
  let changed = false;
  const items = snapshot.items.map((it, i) => {
    const r = results[i];
    if (!r) return it;
    const status = String(r.status ?? it.status);
    const max = Number(r.maxPoints);
    const maxPoints = Number.isFinite(max) && max > 0 ? max : it.maxPoints;
    const awarded = Math.max(0, Math.min(maxPoints, Number(r.awarded) || 0));
    if (status === it.status && awarded === it.awarded && maxPoints === it.maxPoints) return it;
    changed = true;
    return { ...it, status, awarded, maxPoints };
  });
  return changed ? { ...snapshot, items } : snapshot;
}

/** Any written item still waiting for the AI grader. */
export const snapshotPending = (s: PaperSnapshot | null | undefined) => !!s?.items.some((x) => x.status === 'ungraded');

export type PaperScore = {
  earned: number;
  markedMax: number;
  available: number;
  coverage: number;
  /** earned / markedMax × 20, unrounded; null below 50 % coverage or nothing marked. */
  exact20: number | null;
  /** Integer /20 (what is shown); null like exact20. */
  note20: number | null;
  /** Points still waiting for the AI grader. */
  pending: number;
  /** Points of markedMax the AI grader marked (they count, the report says so). */
  aiPoints: number;
};

/**
 * What was really marked (§3): correct / incorrect / partial / unanswered
 * (0 pts) / scaffold-complete count; `ungraded` (AI grade not back) is
 * pending, `manual` (not markable) and `not_chosen` (the other option of a
 * choice group) are left out. note20 = earned / marked × 20 when coverage
 * (marked / available) ≥ 50 %.
 */
export function paperScore(snapshot: PaperSnapshot | null | undefined): PaperScore {
  let earned = 0; let markedMax = 0; let available = 0; let pending = 0; let aiPoints = 0;
  for (const it of snapshot?.items ?? []) {
    if (it.status === 'not_chosen') continue;
    const max = Math.max(0, Number(it.maxPoints) || 0);
    available += max;
    if (it.status === 'ungraded') { pending += max; continue; }
    if (it.status === 'manual') continue;
    markedMax += max;
    earned += Math.max(0, Math.min(max, Number(it.awarded) || 0));
    if (it.ai) aiPoints += max;
  }
  const coverage = available > 0 ? markedMax / available : 0;
  const exact20 = markedMax > 0 && coverage >= BAC_BLANC_MIN_COVERAGE ? (earned / markedMax) * 20 : null;
  return {
    earned, markedMax, available, coverage, exact20,
    note20: exact20 == null ? null : Math.round(exact20), pending, aiPoints: round1(aiPoints),
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// ── Session status ───────────────────────────────────────────────────────────

/**
 * closed: marked closed, or every paper handed in / abandoned, or the window
 * is over and no paper is running (an expired timed paper still running is
 * handed in first; an untimed one left open does not hold the session).
 */
export function sessionStatus(session: BacBlancSession | null | undefined, now: number): 'none' | 'open' | 'closed' {
  if (!session) return 'none';
  if (session.closedAtMs != null) return 'closed';
  if (session.papers.length && session.papers.every(isOver)) return 'closed';
  if (now >= session.windowEndsMs) {
    const holding = session.papers.some((p) => isRunning(p) && p.deadlineMs != null);
    return holding ? 'open' : 'closed';
  }
  return 'open';
}

// ── Report ───────────────────────────────────────────────────────────────────

export type PaperState = 'todo' | 'running' | 'done' | 'pending' | 'unmarked' | 'notSat' | 'abandoned' | 'noPaper';
export type PaperRow = {
  subject: string; examId: string | null; year: number | null; coef: number;
  minutes: number | null; points: number | null;
  state: PaperState;
  remainingMs?: number; deadlineMs?: number | null; usedMs?: number;
  note20?: number | null;
  coverage?: { marked: number; available: number } | null;
  aiPoints?: number;
  delta?: number | null;
  autoHandIn?: boolean;
};
export type FocusChapter = { chapterId: string; title: string; lost: number; subject: string };
export type Hero =
  | { kind: 'count'; done: number; total: number }
  | { kind: 'moyenne'; value: number; target20: number | null; delta: number | null;
      noted: number; total: number; excluded: string[]; dateMs: number; aiPoints: number };

export type BacBlancReport = {
  rows: PaperRow[];
  /** Unrounded moyenne when the gate passes, else null. */
  moyenne: number | null;
  noted: number;
  total: number;
  excluded: string[];
  aiPoints: number;
  focus: FocusChapter[];
};

/** A paper's state at `now` (+ its score when handed in). */
function rowOf(p: SessionPaper, closed: boolean, now: number): { row: PaperRow; score: PaperScore | null } {
  const base: PaperRow = {
    subject: p.subject, examId: p.examId, year: p.year, coef: p.coef, minutes: p.minutes, points: p.points, state: 'todo',
  };
  if (p.abandonedAtMs != null) return { row: { ...base, state: 'abandoned' }, score: null };
  if (p.handedInAtMs != null) {
    const score = paperScore(p.snapshot);
    const end = p.deadlineMs != null ? Math.min(p.handedInAtMs, p.deadlineMs) : p.handedInAtMs;
    const usedMs = p.startedAtMs != null ? Math.max(0, end - p.startedAtMs) : undefined;
    const waiting = score.pending > 0 && now - (p.snapshot?.submittedAtMs ?? p.handedInAtMs) < PENDING_GRACE_MS;
    const state: PaperState = !p.snapshot
      ? (now - p.handedInAtMs < PENDING_GRACE_MS ? 'pending' : 'unmarked')
      : waiting ? 'pending' : score.note20 == null ? 'unmarked' : 'done';
    const coverage = score.available > 0 && score.markedMax < score.available
      ? { marked: round1(score.markedMax), available: round1(score.available) } : null;
    return {
      row: {
        ...base, state, ...(usedMs != null ? { usedMs } : {}),
        note20: state === 'done' ? score.note20 : null,
        coverage, aiPoints: score.aiPoints,
        ...(p.autoHandIn ? { autoHandIn: true } : {}),
      },
      score: state === 'done' ? score : null,
    };
  }
  if (isRunning(p) && !(closed && p.deadlineMs == null)) {
    const c = clockOf(p, now);
    return {
      row: {
        ...base, state: 'running', deadlineMs: p.deadlineMs ?? null,
        ...(c.remainingMs != null ? { remainingMs: c.remainingMs } : { usedMs: Math.max(0, now - (p.startedAtMs as number)) }),
      },
      score: null,
    };
  }
  return { row: { ...base, state: closed ? 'notSat' : 'todo' }, score: null };
}

/**
 * The report (§4): one row per composed subject (coefficient order, no-paper
 * subjects last within their coefficient), the moyenne Σ coef × note / Σ coef
 * over noted subjects when ≥ 3 are noted AND their coefficients are ≥ 60 %
 * of the composed subjects' (else null), per-subject deltas vs `prior`, and
 * the top 3 chapters by points lost (≥ 2 missed questions or ≥ 4 pts, titled).
 */
export function bacBlancReport(session: BacBlancSession, opts: {
  now: number;
  prior?: BacBlancSession | null;
  titleOf?: (chapterId: string) => string | null | undefined;
  nameOf?: (s: string) => string;
}): BacBlancReport {
  const { now, prior, titleOf = () => null, nameOf } = opts;
  const closed = sessionStatus(session, now) === 'closed';
  const coefficients: Coefficients = {};
  for (const p of session.papers) coefficients[p.subject] = p.coef;
  for (const m of session.missing) coefficients[m.subject] = m.coef;

  const priorNotes = new Map<string, number>();
  if (prior) {
    for (const p of prior.papers) {
      const { score } = rowOf(p, true, now);
      if (score?.note20 != null) priorNotes.set(p.subject, score.note20);
    }
  }

  const rows: PaperRow[] = [];
  const noted: Array<{ coef: number; exact: number; ai: number }> = [];
  for (const p of session.papers) {
    const { row, score } = rowOf(p, closed, now);
    if (score?.exact20 != null) {
      noted.push({ coef: p.coef, exact: score.exact20, ai: score.aiPoints });
      const before = priorNotes.get(p.subject);
      row.delta = before != null && row.note20 != null ? row.note20 - before : null;
    }
    rows.push(row);
  }
  for (const m of session.missing) {
    rows.push({ subject: m.subject, examId: null, year: null, coef: m.coef, minutes: null, points: null, state: 'noPaper' });
  }
  rows.sort((a, b) => compareSubjects(a.subject, b.subject, coefficients, nameOf) || (a.state === 'noPaper' ? 1 : 0) - (b.state === 'noPaper' ? 1 : 0));

  const coefAll = session.papers.reduce((n, p) => n + p.coef, 0);
  const coefNoted = noted.reduce((n, x) => n + x.coef, 0);
  const gate = noted.length >= ESTIMATE_MIN_SUBJECTS && coefAll > 0 && coefNoted >= ESTIMATE_MIN_COEF_SHARE * coefAll;
  const moyenne = gate ? noted.reduce((n, x) => n + x.coef * x.exact, 0) / coefNoted : null;
  const excluded = session.missing.filter((m) => m.coef >= EXCLUDED_MIN_COEF)
    .sort((a, b) => b.coef - a.coef || a.subject.localeCompare(b.subject, 'fr')).map((m) => m.subject);
  const aiPoints = round1(noted.reduce((n, x) => n + x.ai, 0));

  return {
    rows, moyenne, noted: noted.length, total: session.papers.length, excluded, aiPoints,
    focus: focusChapters(session.papers.filter((p) => p.handedInAtMs != null && p.abandonedAtMs == null), titleOf),
  };
}

/**
 * The chapters that cost the most points over the papers handed in: lost =
 * max − awarded on marked items (unanswered included; pending, manual and
 * not-chosen items left out). A chapter needs ≥ FOCUS_MIN_QUESTIONS missed
 * questions or ≥ FOCUS_MIN_LOST points; untitled chapters are skipped.
 */
export function focusChapters(papers: SessionPaper[], titleOf: (chapterId: string) => string | null | undefined, max = FOCUS_MAX): FocusChapter[] {
  const acc = new Map<string, { lost: number; missed: number; subject: string }>();
  for (const p of papers) {
    for (const it of p.snapshot?.items ?? []) {
      if (it.status === 'ungraded' || it.status === 'manual' || it.status === 'not_chosen') continue;
      const lost = Math.max(0, (Number(it.maxPoints) || 0) - (Number(it.awarded) || 0));
      if (!(lost > 0)) continue;
      for (const ch of it.chapters ?? []) {
        const cur = acc.get(ch) ?? { lost: 0, missed: 0, subject: p.subject };
        cur.lost += lost;
        cur.missed += 1;
        acc.set(ch, cur);
      }
    }
  }
  const out: FocusChapter[] = [];
  for (const [chapterId, v] of acc) {
    if (!(v.missed >= FOCUS_MIN_QUESTIONS || v.lost >= FOCUS_MIN_LOST)) continue;
    const title = String(titleOf(chapterId) ?? '').trim();
    if (!title) continue;
    out.push({ chapterId, title, lost: Math.round(v.lost), subject: v.subject });
  }
  return out.sort((a, b) => b.lost - a.lost || a.chapterId.localeCompare(b.chapterId)).slice(0, max);
}

/** The previous closed session (by close / creation time) before `session`. */
export function priorSessionOf(session: BacBlancSession | null | undefined, sessions: BacBlancSession[], now: number): BacBlancSession | null {
  if (!session) return null;
  const at = (s: BacBlancSession) => s.closedAtMs ?? s.createdAtMs;
  return sessions
    .filter((s) => s.id !== session.id && s.createdAtMs < session.createdAtMs && sessionStatus(s, now) === 'closed')
    .sort((a, b) => at(b) - at(a))[0] ?? null;
}

// ── View ─────────────────────────────────────────────────────────────────────

export type BacBlancView = {
  mode: 'none' | 'open' | 'report';
  guest: boolean;
  track: string;
  sessionId: string | null;
  windowDaysLeft: number | null;
  papers: PaperRow[];
  hero: Hero;
  focus: FocusChapter[];
  next: {
    action: 'resume' | 'start' | 'report' | 'signIn' | 'plan' | 'mistakes';
    subject?: string; minutes?: number | null; remainingMs?: number; examIds?: string[];
  };
  aiPoints: number;
};

/**
 * The view model the hub / report render (§7). No session: the composition
 * as 'todo' rows (mode 'none'). Guests see the rows; their action is signIn.
 */
export function bacBlancView({ session, sessions = [], composition, guest, track, now, target20 = null, titleOf, nameOf }: {
  /** The open session, else the newest closed one, else null. */
  session: BacBlancSession | null;
  sessions?: BacBlancSession[];
  composition: Composition | null;
  guest: boolean;
  track: string;
  now: number;
  target20?: number | null;
  titleOf?: (chapterId: string) => string | null | undefined;
  nameOf?: (s: string) => string;
}): BacBlancView {
  if (!session) {
    const papers: PaperRow[] = composition
      ? bacBlancReport(newSession({ id: '', track, composition, now }), { now, nameOf }).rows
      : [];
    const first = papers.find((p) => p.state === 'todo');
    return {
      mode: 'none', guest, track, sessionId: null, windowDaysLeft: null, papers,
      hero: { kind: 'count', done: 0, total: composition?.papers.length ?? 0 },
      focus: [],
      next: guest ? { action: 'signIn' } : first ? { action: 'start', subject: first.subject, minutes: first.minutes } : { action: 'plan' },
      aiPoints: 0,
    };
  }
  const status = sessionStatus(session, now);
  const prior = priorSessionOf(session, sessions, now);
  const report = bacBlancReport(session, { now, prior, titleOf, nameOf });
  const closed = status === 'closed';
  const handedIn = report.rows.filter((r) => r.state === 'done' || r.state === 'pending' || r.state === 'unmarked').length;

  let priorMoyenne: number | null = null;
  if (prior) {
    priorMoyenne = typeof prior.moyenne === 'number' ? prior.moyenne : (() => {
      const m = bacBlancReport(prior, { now }).moyenne;
      return m == null ? null : Math.round(m);
    })();
  }
  const value = report.moyenne == null ? null : Math.round(report.moyenne);
  const hero: Hero = value != null
    ? {
      kind: 'moyenne', value, target20: typeof target20 === 'number' && target20 > 0 ? target20 : null,
      delta: priorMoyenne != null ? value - priorMoyenne : null,
      noted: report.noted, total: report.total, excluded: report.excluded,
      dateMs: session.closedAtMs ?? now, aiPoints: report.aiPoints,
    }
    : { kind: 'count', done: closed ? report.noted : handedIn, total: report.total };

  const running = report.rows.find((r) => r.state === 'running');
  const todo = report.rows.find((r) => r.state === 'todo');
  const sat = session.papers.filter((p) => p.handedInAtMs != null && p.abandonedAtMs == null).map((p) => p.examId);
  let next: BacBlancView['next'];
  if (guest) next = { action: 'signIn' };
  else if (running) next = { action: 'resume', subject: running.subject, minutes: running.minutes, ...(running.remainingMs != null ? { remainingMs: running.remainingMs } : {}) };
  else if (!closed && todo) next = { action: 'start', subject: todo.subject, minutes: todo.minutes };
  else if (!closed) next = { action: 'report' };
  else if (sat.length) next = { action: 'mistakes', examIds: sat };
  else next = { action: 'plan' };

  return {
    mode: closed ? 'report' : 'open',
    guest, track: session.track, sessionId: session.id,
    windowDaysLeft: closed ? null : Math.max(0, Math.ceil((session.windowEndsMs - now) / DAY)),
    papers: report.rows,
    hero,
    focus: closed ? report.focus : [],
    next,
    aiPoints: report.aiPoints,
  };
}

/** Close a session that just ended: stamp it and keep its moyenne (integer, gate applied). */
export function closeSession(session: BacBlancSession, now: number): BacBlancSession {
  if (session.closedAtMs != null) return session;
  const m = bacBlancReport(session, { now }).moyenne;
  return { ...session, closedAtMs: now, moyenne: m == null ? null : Math.round(m), updatedAtMs: now };
}

// ── Two devices ──────────────────────────────────────────────────────────────

/**
 * Join two session lists (phone + account): by session id; per paper the
 * newest `updatedAtMs` wins; the session's own fields (closed, moyenne,
 * focus) from the newer copy. Newest SESSIONS_KEPT sessions kept.
 */
export function mergeSessions(a: BacBlancSession[] | null | undefined, b: BacBlancSession[] | null | undefined): BacBlancSession[] {
  const by = new Map<string, BacBlancSession>();
  for (const s of [...(a ?? []), ...(b ?? [])]) {
    if (!s?.id) continue;
    const cur = by.get(s.id);
    if (!cur) { by.set(s.id, s); continue; }
    const [newer, older] = (s.updatedAtMs ?? 0) >= (cur.updatedAtMs ?? 0) ? [s, cur] : [cur, s];
    const papers = new Map<string, SessionPaper>();
    for (const p of older.papers ?? []) papers.set(p.subject, p);
    for (const p of newer.papers ?? []) {
      const o = papers.get(p.subject);
      papers.set(p.subject, !o || (p.updatedAtMs ?? 0) >= (o.updatedAtMs ?? 0) ? p : o);
    }
    const order = (newer.papers ?? []).map((p) => p.subject);
    const list = [...papers.values()].sort((x, y) => {
      const ix = order.indexOf(x.subject); const iy = order.indexOf(y.subject);
      return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy);
    });
    by.set(s.id, {
      ...newer,
      closedAtMs: newer.closedAtMs ?? older.closedAtMs,
      focusWritten: newer.focusWritten || older.focusWritten,
      papers: list,
    });
  }
  return [...by.values()].sort((x, y) => y.createdAtMs - x.createdAtMs).slice(0, SESSIONS_KEPT);
}

/** The session the hub is about: the open one, else the newest. */
export function currentSessionOf(sessions: BacBlancSession[], now: number): BacBlancSession | null {
  const sorted = [...sessions].sort((a, b) => b.createdAtMs - a.createdAtMs);
  return sorted.find((s) => sessionStatus(s, now) === 'open') ?? sorted[0] ?? null;
}

/** Exam ids in any Bac blanc (they count as seen for the next composition). */
export function sessionExamIds(sessions: BacBlancSession[]): Set<string> {
  return new Set(sessions.flatMap((s) => s.papers.map((p) => p.examId)).filter(Boolean));
}

/** Apply `fn` to one paper of a session (stamps updatedAtMs). */
export function updatePaper(session: BacBlancSession, subject: string, fn: (p: SessionPaper) => SessionPaper, now: number): BacBlancSession {
  let hit = false;
  const papers = session.papers.map((p) => {
    if (p.subject !== subject) return p;
    hit = true;
    const next = fn(p);
    return next === p ? p : { ...next, updatedAtMs: now };
  });
  return hit ? { ...session, papers, updatedAtMs: now } : session;
}
