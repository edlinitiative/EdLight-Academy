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
import { isSubjectSkillId, type SkillMap, type SkillRecord } from './skills';
import { chapterInfo } from '../data/questionChapters';

export type ReadinessExam = 'bac' | '9e';

export function readinessExamForGrade(grade: string | null | undefined): ReadinessExam | null {
  if (grade === 'NS4') return 'bac';
  if (grade === '9e') return '9e';
  return null;
}

/** The readiness goal drawn on the meters ("Objectif 80", Ted's direction A). */
export const READINESS_TARGET = 80;

/**
 * A readiness scope: one of the national exams, or a university concours
 * (Mon Bac, utils/monBac). 'concours' is only reached through the optional
 * scope params below; Home and every older caller pass 'bac' / '9e'.
 */
export type ScopeExam = ReadinessExam | 'concours';

/** Catalog `level` strings of each readiness exam. */
const LEVEL_OF: Record<ScopeExam, { catalog: RegExp; route: string }> = {
  bac: { catalog: /bac|terminale/i, route: 'terminale' },
  '9e': { catalog: /9/, route: '9e' },
  concours: { catalog: /univ/i, route: 'university' },
};

/**
 * Optional scope narrowing, shared by buildPreparation, subjectAttempts,
 * levelPaperCounts and mockExamTarget (Mon Bac's concours of one school):
 *   levelRe  replaces the exam's catalog level pattern
 *   inScope  a catalog entry must also pass it (a paper of another school
 *            neither scores nor counts)
 * Both default to "no change", so existing callers behave exactly as before.
 */
export type ScopeParams = {
  levelRe?: RegExp;
  inScope?: (entry: any) => boolean;
  /** Which skills (utils/skills) count toward this exam; default skillInExam(exam). */
  skillIn?: (id: string, rec: Pick<SkillRecord, 'chapterId'>) => boolean;
};

/** Taxonomy level ("9e" / "terminale" / "university") of each scope exam. */
const SKILL_LEVEL: Record<ScopeExam, string> = { bac: 'terminale', '9e': '9e', concours: 'university' };

/**
 * The level a skill belongs to (the skill model itself is not level-specific):
 *   chapter in the questionChapters taxonomy  its `level` (a Bac paper's
 *                                             NSII chapter is "terminale")
 *   other course chapter ("PHYS-NSIV:3")      NSIV → terminale, NSI / 9e
 *                                             codes → 9e, NSII / NSIII → none
 *   subject skill ("subj:Anglais"), unknown   null
 */
export function skillLevelOf(id: string, rec?: Pick<SkillRecord, 'chapterId'> | null): string | null {
  if (isSubjectSkillId(id)) return null;
  const ch = rec?.chapterId ?? id;
  const tx = chapterInfo(ch)?.level;
  if (tx) return tx;
  const code = /-([A-Z0-9]+):/i.exec(ch)?.[1]?.toUpperCase();
  if (!code) return null;
  if (code === 'NSIV') return 'terminale';
  if (code === 'NSI' || /^9/.test(code)) return '9e';
  return 'none';
}

/**
 * The skills that count toward an exam's readiness: chapters of that exam's
 * level only (a Bac chapter never lifts the 9e and vice versa). Skills of no
 * known level (subject skills, untagged chapter ids) count for the Bac only,
 * the default exam they were always counted for.
 */
export function skillInExam(exam: ScopeExam): (id: string, rec?: Pick<SkillRecord, 'chapterId'> | null) => boolean {
  const want = SKILL_LEVEL[exam];
  return (id, rec) => {
    const lvl = skillLevelOf(id, rec);
    return lvl == null ? exam === 'bac' : lvl === want;
  };
}

function scopeTest(exam: ScopeExam, scope: ScopeParams = {}): (entry: any) => boolean {
  const re = scope.levelRe ?? LEVEL_OF[exam].catalog;
  const extra = scope.inScope;
  return (entry: any) => re.test(String(entry?.level ?? entry?.niveau ?? '')) && (!extra || extra(entry));
}

export type PreparationRow = {
  subject: string;
  /** null = no scored attempt yet (never shown as 0 %). */
  pct: number | null;
  /** Submitted papers behind the score. */
  exams: number;
  /** Graded questions behind the score (correct + incorrect). */
  questions: number;
  /** Newest scored answer behind the row (ms), only with `withLastAt`. */
  lastAt?: number;
};

export type Preparation = {
  /** Coefficient-weighted average over subjects with data; null without data. */
  overall: number | null;
  rows: PreparationRow[];
  exams: number;
};

/** Practice sets that are NOT assessments: hand-picked from the student's
 *  errors, or the daily drill. Their answers reach readiness only through the
 *  skill model (right answers raise it, wrong ones never lower it). */
const PRACTICE_ID = /^custom-(daily|mistakes|similar|review)-/;

/** True for a result that counts as an assessment paper in readiness. */
export function isAssessmentResult(r: any): boolean {
  if (!r) return false;
  const id = String(r.exam_id ?? r.id ?? '');
  if (PRACTICE_ID.test(id)) return false;
  const kind = r.practice ?? r.kind;
  if (kind === 'daily' || kind === 'mistakes' || kind === 'similar' || kind === 'review') return false;
  if (r.daily === true) return false;
  return true;
}

/** A paper's weight halves every READINESS_HALF_LIFE_DAYS (undated papers weigh 1). */
export const READINESS_HALF_LIFE_DAYS = 60;
/** Most a single skill can weigh (in questions), so a long-practised chapter can't drown the rest. */
export const SKILL_WEIGHT_CAP = 12;

const recencyWeight = (t: number, now: number) => (t > 0 && now > t ? Math.pow(0.5, (now - t) / (READINESS_HALF_LIFE_DAYS * 86_400_000)) : 1);

export type SkillReadiness = { pct: number; weight: number; questions: number; /** Newest answer on the subject's skills (ms). */ lastAt?: number };

/**
 * Readiness per subject from the skill model: each skill's readiness
 * estimate (skills.ts `rd`) weighted by the mixed-set answers behind it
 * (capped). Skills with no mixed-set answer yet carry no weight. Records
 * written before `rd` existed use their estimate and their mixed attempts.
 */
export function skillReadinessBySubject(skills: SkillMap | null | undefined, normalize: (raw: string) => string, skillIn?: (id: string, rec: Pick<SkillRecord, 'chapterId'>) => boolean): Record<string, SkillReadiness> {
  const acc: Record<string, { num: number; w: number; q: number; last: number }> = {};
  for (const [id, rec] of Object.entries(skills ?? {})) {
    if (!rec || !rec.n) continue;
    if (skillIn && !skillIn(id, rec)) continue;
    const raw = rec.subject ?? (id.startsWith('subj:') ? id.slice(5) : '');
    const subject = raw ? normalize(raw) : '';
    if (!subject || subject === 'Autre') continue;
    const n = typeof rec.rn === 'number' ? rec.rn : (rec.recent ?? []).filter((a) => a.m === 1).length;
    if (n <= 0) continue;
    const rd = typeof rec.rd === 'number' ? rec.rd : rec.ewma;
    const w = Math.min(n, SKILL_WEIGHT_CAP);
    const a = (acc[subject] ??= { num: 0, w: 0, q: 0, last: 0 });
    a.num += rd * 100 * w; a.w += w; a.q += n;
    a.last = Math.max(a.last, Number(rec.lastAt) || 0);
  }
  const out: Record<string, SkillReadiness> = {};
  for (const [s, a] of Object.entries(acc)) if (a.w > 0) out[s] = { pct: a.num / a.w, weight: a.w, questions: Math.round(a.q), ...(a.last > 0 ? { lastAt: a.last } : {}) };
  return out;
}

/**
 * Readiness for ONE exam, from the student's own work at that exam's level
 * only (a 9e AF paper never counts toward the Bac and vice versa).
 *
 * Per subject, a weighted mean of:
 *   - assessment papers (real papers, custom papers, the diagnostic, which is
 *     the first data point): each paper's % weighted by its graded questions
 *     and by recency (half-life 60 days). Daily / mistakes / similar /
 *     review sets are NOT papers here (isAssessmentResult).
 *   - the skill model (`skills`, optional): see skillReadinessBySubject;
 *     only the skills of the exam's level (skillIn, default skillInExam).
 * Overall: weighted by the série coefficients.
 *
 * Drills move it a little both ways (a right drill answer lifts the skill's
 * estimate, a wrong one pulls it back, never below where the last mixed set
 * left it: skills.ts `ra`), so drills alone can't inflate readiness and
 * practising one's errors can't sink it, while a mixed set (the daily, a
 * paper) measures honestly in both directions.
 *
 * `subjects` lists the exam's subjects (the série's coefficient table, or the
 * catalog's subjects) so the page shows every subject, the ones not started
 * with pct null. Rows: weakest first, then the subjects with no data.
 */
export function buildPreparation({ exam, results, index, subjects = [], coefficients = {}, normalize, hideWithoutPapers = false, skills, now = Date.now(), levelRe, inScope, skillIn, withLastAt = false }: ScopeParams & {
  exam: ScopeExam;
  results: any[];
  index: any[];
  subjects?: string[];
  coefficients?: Record<string, number>;
  normalize: (raw: string) => string;
  /** Drop subjects with no score AND no listed paper of that level (e.g.
   *  Français at Bac: in the série table, but the catalog has no Bac paper). */
  hideWithoutPapers?: boolean;
  /** The student's skill map (services/skillStore), when available. */
  skills?: SkillMap | null;
  now?: number;
  /** Attach each row's newest scored answer (`lastAt`), for Mon Bac's freshness gate. */
  withLastAt?: boolean;
}): Preparation {
  const lvl = LEVEL_OF[exam];
  const inLevel = scopeTest(exam, { levelRe, inScope });
  const entryById = new Map<string, any>();
  for (const e of index || []) {
    const id = String(e?.exam_id ?? e?.id ?? '');
    if (id) entryById.set(id, e);
  }
  const acc = new Map<string, { num: number; w: number; exams: number; questions: number; last: number }>();
  const add = (sub: string, pct: number, questions: number, t: number) => {
    const q = Math.max(1, questions);
    const w = q * recencyWeight(t, now);
    const cur = acc.get(sub) ?? { num: 0, w: 0, exams: 0, questions: 0, last: 0 };
    cur.num += Math.max(0, Math.min(100, pct)) * w;
    cur.w += w;
    cur.exams += 1;
    cur.questions += questions;
    cur.last = Math.max(cur.last, t);
    acc.set(sub, cur);
  };
  for (const r of results || []) {
    if (!r || !isAssessmentResult(r)) continue;
    const id = String(r.exam_id ?? r.id ?? '');
    const entry = entryById.get(id);
    const ofLevel = entry
      ? inLevel(entry)
      : String(r.level ?? '') === lvl.route; // custom papers carry the route level
    if (!ofLevel) continue;
    const t = Number(r.submitted_at_ms ?? r.submittedAtMs ?? 0) || 0;
    // A mixed paper (diagnostic, multi-subject custom exam) carries a
    // per-subject breakdown: credit each question to its own subject.
    if (r.subjectBreakdown && typeof r.subjectBreakdown === 'object') {
      for (const [raw, b] of Object.entries<any>(r.subjectBreakdown)) {
        const sub = normalize(raw);
        const total = Number(b?.total) || 0;
        if (!sub || sub === 'Autre' || total <= 0) continue;
        add(sub, ((Number(b?.earned) || 0) / total) * 100, (Number(b?.correct) || 0) + (Number(b?.incorrect) || 0), t);
      }
      continue;
    }
    const subject = normalize(String(r.subject || entry?.subject || ''));
    if (!subject || subject === 'Autre' || subject.includes(',')) continue;
    const pct = Number(r.percentage ?? r.scorePct ?? r.summary?.percentage);
    if (!Number.isFinite(pct)) continue;
    add(subject, pct, (Number(r.summary?.correctCount) || 0) + (Number(r.summary?.incorrectCount) || 0), t);
  }

  const fromSkills = skills ? skillReadinessBySubject(skills, normalize, skillIn ?? skillInExam(exam)) : {};
  const papers = levelPaperCounts(index, exam, normalize, { levelRe, inScope });
  const names = new Set<string>([...subjects, ...acc.keys()]);
  // Skill-only subjects show when they belong to the exam (or no list is given).
  for (const s of Object.keys(fromSkills)) if (!subjects.length || subjects.includes(s)) names.add(s);
  if (hideWithoutPapers) for (const n of Array.from(names)) if (!acc.has(n) && !fromSkills[n] && !papers[n]) names.delete(n);
  const rows: PreparationRow[] = Array.from(names).map((subject) => {
    const a = acc.get(subject);
    const k = fromSkills[subject];
    const w = (a?.w ?? 0) + (k?.weight ?? 0);
    if (w <= 0) return withLastAt ? { subject, pct: null, exams: 0, questions: 0, lastAt: 0 } : { subject, pct: null, exams: 0, questions: 0 };
    const num = (a?.num ?? 0) + (k ? k.pct * k.weight : 0);
    const row: PreparationRow = { subject, pct: Math.round(num / w), exams: a?.exams ?? 0, questions: (a?.questions ?? 0) + (k?.questions ?? 0) };
    if (withLastAt) row.lastAt = Math.max(a?.last ?? 0, k?.lastAt ?? 0);
    return row;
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
export function subjectAttempts({ exam, results, index, subject, normalize, levelRe, inScope }: ScopeParams & {
  exam: ScopeExam; results: any[]; index: any[]; subject: string; normalize: (raw: string) => string;
}): SubjectAttempt[] {
  const lvl = LEVEL_OF[exam];
  const inLevel = scopeTest(exam, { levelRe, inScope });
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
    const ofLevel = entry ? inLevel(entry) : String(r.level ?? '') === lvl.route;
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
export function levelPaperCounts(index: any[], exam: ScopeExam, normalize: (raw: string) => string, scope: ScopeParams = {}): Record<string, number> {
  const inLevel = scopeTest(exam, scope);
  const out: Record<string, number> = {};
  for (const e of index || []) {
    if (e?.hidden || !inLevel(e)) continue;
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
export function mockExamTarget({ rows, index, exam, normalize, inTrack = () => true, levelRe, inScope }: ScopeParams & {
  rows: PreparationRow[]; index: any[]; exam: ScopeExam; normalize: (raw: string) => string;
  inTrack?: (entry: any) => boolean;
}): MockExamTarget {
  const papers = levelPaperCounts(index, exam, normalize, { levelRe, inScope });
  const weakest = rows.find((r) => r.pct != null && (papers[r.subject] ?? 0) > 0);
  if (weakest) return { kind: 'browser', subject: weakest.subject };
  const inLevel = scopeTest(exam, { levelRe, inScope });
  const pool = (index || []).filter((e) => !e?.hidden && inLevel(e) && inTrack(e));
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
