/**
 * Which national exam a student's readiness is shown for (Ted, 2026-12-28:
 * "someone not waiting for the Bac based on their grade shouldn't see it").
 *
 *   NS4 (Terminale)  → 'bac'  "Prêt pour le Bac"
 *   9e AF            → '9e'   "Prêt pour le 9e" (only when that readiness exists)
 *   everything else  → null   (7e, 8e, NS1–NS3, Post-bac/université, unknown)
 *
 * The grade is the stored one (store `grade`, the class picker's codes).
 * Shared by Home and the Examens tab so both surfaces agree.
 */
export type ReadinessExam = 'bac' | '9e';

export function readinessExamForGrade(grade: string | null | undefined): ReadinessExam | null {
  if (grade === 'NS4') return 'bac';
  if (grade === '9e') return '9e';
  return null;
}

/** The readiness goal drawn on the meters ("Objectif 80", Ted's direction A). */
export const READINESS_TARGET = 80;

/** Catalog `level` strings of each readiness exam. */
const LEVEL_OF: Record<ReadinessExam, { catalog: RegExp; route: string }> = {
  bac: { catalog: /bac|terminale/i, route: 'terminale' },
  '9e': { catalog: /9/, route: '9e' },
};

export type PreparationRow = {
  subject: string;
  /** null = no scored attempt yet (never shown as 0 %). */
  pct: number | null;
  /** Submitted papers behind the score. */
  exams: number;
  /** Graded questions behind the score (correct + incorrect). */
  questions: number;
};

export type Preparation = {
  /** Coefficient-weighted average over subjects with data; null without data. */
  overall: number | null;
  rows: PreparationRow[];
  exams: number;
};

/**
 * Readiness for ONE exam, from the student's own submitted papers of that
 * exam's level only (a 9e AF paper never counts toward the Bac and vice
 * versa). Same arithmetic as services/readinessService: per-subject average
 * of the paper percentages, overall weighted by the série coefficients.
 *
 * `subjects` lists the exam's subjects (the série's coefficient table, or the
 * catalog's subjects) so the page shows every subject, the ones not started
 * with pct null. Rows: weakest first, then the subjects with no data.
 */
export function buildPreparation({ exam, results, index, subjects = [], coefficients = {}, normalize, hideWithoutPapers = false }: {
  exam: ReadinessExam;
  results: any[];
  index: any[];
  subjects?: string[];
  coefficients?: Record<string, number>;
  normalize: (raw: string) => string;
  /** Drop subjects with no score AND no listed paper of that level (e.g.
   *  Français at Bac: in the série table, but the catalog has no Bac paper). */
  hideWithoutPapers?: boolean;
}): Preparation {
  const lvl = LEVEL_OF[exam];
  const entryById = new Map<string, any>();
  for (const e of index || []) {
    const id = String(e?.exam_id ?? e?.id ?? '');
    if (id) entryById.set(id, e);
  }
  const acc = new Map<string, { sum: number; exams: number; questions: number }>();
  for (const r of results || []) {
    if (!r) continue;
    const id = String(r.exam_id ?? r.id ?? '');
    const entry = entryById.get(id);
    const ofLevel = entry
      ? lvl.catalog.test(String(entry.level ?? entry.niveau ?? ''))
      : String(r.level ?? '') === lvl.route; // custom papers carry the route level
    if (!ofLevel) continue;
    // A mixed paper (daily practice, multi-subject custom exam) carries a
    // per-subject breakdown: credit each question to its own subject.
    if (r.subjectBreakdown && typeof r.subjectBreakdown === 'object') {
      for (const [raw, b] of Object.entries<any>(r.subjectBreakdown)) {
        const sub = normalize(raw);
        const total = Number(b?.total) || 0;
        if (!sub || sub === 'Autre' || total <= 0) continue;
        const cur = acc.get(sub) ?? { sum: 0, exams: 0, questions: 0 };
        cur.sum += Math.max(0, Math.min(100, ((Number(b?.earned) || 0) / total) * 100));
        cur.exams += 1;
        cur.questions += (Number(b?.correct) || 0) + (Number(b?.incorrect) || 0);
        acc.set(sub, cur);
      }
      continue;
    }
    const subject = normalize(String(r.subject || entry?.subject || ''));
    if (!subject || subject === 'Autre' || subject.includes(',')) continue;
    const pct = Number(r.percentage ?? r.scorePct ?? r.summary?.percentage);
    if (!Number.isFinite(pct)) continue;
    const cur = acc.get(subject) ?? { sum: 0, exams: 0, questions: 0 };
    cur.sum += Math.max(0, Math.min(100, pct));
    cur.exams += 1;
    cur.questions += (Number(r.summary?.correctCount) || 0) + (Number(r.summary?.incorrectCount) || 0);
    acc.set(subject, cur);
  }

  const papers = levelPaperCounts(index, exam, normalize);
  const names = new Set<string>([...subjects, ...acc.keys()]);
  if (hideWithoutPapers) for (const n of Array.from(names)) if (!acc.has(n) && !papers[n]) names.delete(n);
  const rows: PreparationRow[] = Array.from(names).map((subject) => {
    const a = acc.get(subject);
    return a
      ? { subject, pct: Math.round(a.sum / a.exams), exams: a.exams, questions: a.questions }
      : { subject, pct: null, exams: 0, questions: 0 };
  });
  rows.sort((x, y) => {
    if (x.pct == null && y.pct == null) return (coefficients[y.subject] ?? 1) - (coefficients[x.subject] ?? 1) || x.subject.localeCompare(y.subject, 'fr');
    if (x.pct == null) return 1;
    if (y.pct == null) return -1;
    return x.pct - y.pct || x.subject.localeCompare(y.subject, 'fr');
  });

  let w = 0; let sum = 0; let exams = 0;
  for (const r of rows) {
    if (r.pct == null) continue;
    const c = coefficients[r.subject] ?? 1;
    sum += r.pct * c; w += c; exams += r.exams;
  }
  return { overall: w > 0 ? Math.round(sum / w) : null, rows, exams };
}

/**
 * First day of each national exam session, from the MENFP official
 * 2026-2027 school calendar: the NS4 / Bac permanent exams run 2027-06-28 →
 * 07-01, the 9e AF (fondamental) exams 2027-06-14 → 06-17. Update yearly.
 */
export const EXAM_START_DATES: Record<ReadinessExam, string> = {
  bac: '2027-06-28',
  '9e': '2027-06-14',
};

/**
 * Whole calendar days from `now` (local) to the exam's first day: 0 on the
 * day itself, never negative. Null once the session has started (from the
 * day after the start date) or without a known date, so the "N j" hides.
 */
export function daysUntilExam(exam: ReadinessExam | null | undefined, now: Date = new Date()): number | null {
  if (!exam) return null;
  const iso = EXAM_START_DATES[exam];
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const start = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((start - today) / 86_400_000);
  return days >= 0 ? days : null;
}

export type SubjectAttempt = { examId: string; entry: any | null; result: any; t: number; pct: number };

/**
 * The scored papers behind one subject's readiness (same level and subject
 * rules as buildPreparation), newest first.
 */
export function subjectAttempts({ exam, results, index, subject, normalize }: {
  exam: ReadinessExam; results: any[]; index: any[]; subject: string; normalize: (raw: string) => string;
}): SubjectAttempt[] {
  const lvl = LEVEL_OF[exam];
  const entryById = new Map<string, any>();
  for (const e of index || []) {
    const id = String(e?.exam_id ?? e?.id ?? '');
    if (id) entryById.set(id, e);
  }
  const out: SubjectAttempt[] = [];
  for (const r of results || []) {
    if (!r) continue;
    const id = String(r.exam_id ?? r.id ?? '');
    const entry = entryById.get(id) ?? null;
    const ofLevel = entry ? lvl.catalog.test(String(entry.level ?? entry.niveau ?? '')) : String(r.level ?? '') === lvl.route;
    if (!ofLevel) continue;
    if (normalize(String(r.subject || entry?.subject || '')) !== subject) continue;
    const pct = Number(r.percentage ?? r.scorePct ?? r.summary?.percentage);
    if (!Number.isFinite(pct)) continue;
    const t = Number(r.submitted_at_ms ?? r.submittedAtMs ?? 0) || 0;
    out.push({ examId: id, entry, result: r, t, pct: Math.round(Math.max(0, Math.min(100, pct))) });
  }
  return out.sort((a, b) => b.t - a.t);
}


/** Listed papers per (normalised) subject for an exam's level. */
export function levelPaperCounts(index: any[], exam: ReadinessExam, normalize: (raw: string) => string): Record<string, number> {
  const lvl = LEVEL_OF[exam];
  const out: Record<string, number> = {};
  for (const e of index || []) {
    if (e?.hidden || !lvl.catalog.test(String(e?.level ?? e?.niveau ?? ''))) continue;
    const s = normalize(String(e?.subject ?? ''));
    if (s) out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}

/** Core subjects, in the order a first mock exam is offered. */
const CORE_ORDER = ['Mathématiques', 'Physique', 'Chimie', 'SVT', 'Français', 'Histoire-Géo', 'Anglais'];

export type MockExamTarget =
  | { kind: 'browser'; subject: string }
  | { kind: 'overview'; examId: string; subject: string }
  | { kind: 'landing' };

/**
 * Where "Examen blanc" goes (Ted: "when I click on examen blanc it says
 * nothing found"). With scores: the weakest scored subject's papers, if it
 * has any. Without: straight to a real paper — the newest one in a core
 * subject (Maths first) that fits the student's série. Never an empty list.
 */
export function mockExamTarget({ rows, index, exam, normalize, inTrack = () => true }: {
  rows: PreparationRow[]; index: any[]; exam: ReadinessExam; normalize: (raw: string) => string;
  inTrack?: (entry: any) => boolean;
}): MockExamTarget {
  const papers = levelPaperCounts(index, exam, normalize);
  const weakest = rows.find((r) => r.pct != null && (papers[r.subject] ?? 0) > 0);
  if (weakest) return { kind: 'browser', subject: weakest.subject };
  const lvl = LEVEL_OF[exam];
  const pool = (index || []).filter((e) => !e?.hidden && lvl.catalog.test(String(e?.level ?? e?.niveau ?? '')) && inTrack(e));
  const yearOf = (e: any) => parseInt(String(e?.year ?? '0'), 10) || 0;
  for (const subject of [...CORE_ORDER, ...Object.keys(papers)]) {
    const best = pool
      .filter((e) => normalize(String(e?.subject ?? '')) === subject)
      .sort((a, b) => yearOf(b) - yearOf(a))[0];
    if (best) return { kind: 'overview', examId: String(best.exam_id ?? best.id), subject };
  }
  return { kind: 'landing' };
}


export type SubjectBreakdown = Record<string, { earned: number; total: number; correct: number; incorrect: number }>;

/**
 * Per-subject score of a mixed paper, saved with its result at submission so
 * readiness credits each question to its own subject. `subjectOf(i)` names
 * question i's subject (its section). Ungraded / manual questions are left
 * out, as in the paper's own percentage.
 */
export function subjectBreakdownOf(results: { status?: string; awarded?: number; maxPoints?: number }[], subjectOf: (i: number) => string): SubjectBreakdown {
  const out: SubjectBreakdown = {};
  results.forEach((r, i) => {
    const sub = subjectOf(i);
    if (!sub || !r || r.status === 'ungraded' || r.status === 'manual') return;
    const b = (out[sub] ??= { earned: 0, total: 0, correct: 0, incorrect: 0 });
    b.total += Number(r.maxPoints) || 0;
    b.earned += Number(r.awarded) || 0;
    if (r.status === 'correct' || r.status === 'scaffold-complete') b.correct += 1;
    else if (r.status === 'incorrect' || r.status === 'unanswered') b.incorrect += 1;
  });
  for (const k of Object.keys(out)) if (out[k].total <= 0) delete out[k];
  return out;
}
