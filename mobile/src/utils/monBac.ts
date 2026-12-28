/**
 * Mon Bac (Examens tab, Ted 2026-12-28/29: "someone in NS4 shouldn't really
 * see exams from 9th grade"): each student sees THEIR exam, from their class,
 * filière and école visée. Pure logic, no React (hooks/useMonBac composes it).
 *
 *   resolveMyExam      class (+ filière / school) → the exam the page is about
 *   scopeFilter        catalog entry → in that exam's papers?
 *   standingOf         the hero: "≈ 12/20" (estimate), "62 %" (readiness),
 *                      "182 j" (countdown) or nothing, with the honesty gate
 *   subjectsInScope    the scope's subjects with papers, in the R18 order
 *   annalesByYear      listed papers per year, newest first, "modèle" apart
 *   chapterFrequency   how often each chapter comes up in the scope's papers
 *
 * True data only: a subject without enough answers has no /20, a scope
 * without papers has no subjects, and the /20 never includes a subject the
 * catalogue has no paper for (Bac Français: "sans Français").
 */
import { daysUntilExam, skillInExam, type ScopeExam, type ScopeParams } from './examReadiness';
import { paperInTrack } from './examTracks';
import { schoolOf, schoolShortName } from './examSchools';
import { isListedExam, normalizeSubject } from './examUtils';
import { compareSubjects, type Coefficients } from '../components/courses/subjectOrder';
import { practisableCountsOfExam } from '../data/questionChapters';
import { ESTIMATE_MIN_QUESTIONS } from './sessionSummary';

// ── 1. Exam resolution ───────────────────────────────────────────────────────

export type MyExamKind = 'bac' | '9e' | 'concours';
export type MyExam = {
  kind: MyExamKind;
  /** false = "next exam" light mode (7e, 8e, NS1–NS3, no grade yet). */
  own: boolean;
  /** ExamBrowser / ExamTake route level. */
  level: 'terminale' | '9e' | 'university';
  catalogLevel: 'baccalaureat' | '9eme_af' | 'universite';
  /** Bac série (SMP, SVT, SES, LET, ARTS); Bac only. */
  track: string | null;
  /** Canonical school key (utils/examSchools); concours only. */
  school: string | null;
  title: { fr: string; ht: string };
  /** What the setup sheet should ask, in order. */
  missing: Array<'grade' | 'track' | 'school'>;
};

/** The Bac séries (TRACK_LEVEL 'baccalaureat'). PREFAC is not a série. */
export const BAC_SERIES = ['SVT', 'SMP', 'SES', 'LET', 'ARTS'] as const;
const SERIES_NAME: Record<string, string> = { SVT: 'SVT', SMP: 'SMP', SES: 'SES', LET: 'LET', ARTS: 'Arts' };

const bacSerie = (track: string | null | undefined): string | null => {
  const t = String(track ?? '').trim().toUpperCase();
  return (BAC_SERIES as readonly string[]).includes(t) ? t : null;
};

const LEVELS: Record<MyExamKind, Pick<MyExam, 'level' | 'catalogLevel'>> = {
  bac: { level: 'terminale', catalogLevel: 'baccalaureat' },
  '9e': { level: '9e', catalogLevel: '9eme_af' },
  concours: { level: 'university', catalogLevel: 'universite' },
};

function bacExam(track: string | null, own: boolean, missing: MyExam['missing']): MyExam {
  const name = track ? ` ${SERIES_NAME[track] ?? track}` : '';
  return { kind: 'bac', own, ...LEVELS.bac, track, school: null, title: { fr: `Bac${name}`, ht: `Bak${name}` }, missing };
}

function nineExam(own: boolean): MyExam {
  return { kind: '9e', own, ...LEVELS['9e'], track: null, school: null, title: { fr: '9ᵉ AF', ht: '9yèm AF' }, missing: [] };
}

function concoursExam(school: string | null): MyExam {
  const name = school ? ` ${schoolShortName(school)}` : '';
  return {
    kind: 'concours', own: true, ...LEVELS.concours, track: null, school,
    title: { fr: `Concours${name}`, ht: `Konkou${name}` }, missing: school ? [] : ['school'],
  };
}

/**
 * The student's exam from their class (store `grade`), filière (store
 * `track`) and école visée (canonical key). See SPEC §1.
 */
export function resolveMyExam(p: { grade: string | null | undefined; track: string | null | undefined; school: string | null | undefined; now?: Date }): MyExam {
  const track = bacSerie(p.track);
  const school = p.school && String(p.school).trim() && p.school !== 'all' ? String(p.school).trim() : null;
  switch (p.grade) {
    case 'NS4':
      // After the Bac session (no countdown left) a student with an école
      // visée is preparing the concours.
      if (school && daysUntilExam('bac', p.now ?? new Date()) == null) return concoursExam(school);
      return bacExam(track, true, track ? [] : ['track']);
    case '9e':
      return nineExam(true);
    case 'POSTBAC':
      return concoursExam(school);
    case 'NS1': case 'NS2': case 'NS3':
      return bacExam(track, false, []);
    case '7e': case '8e':
      return nineExam(false);
    default:
      return bacExam(track, false, ['grade']);
  }
}

// ── Scope ────────────────────────────────────────────────────────────────────

/** Catalog `level` pattern of each exam kind (as utils/examReadiness). */
export const LEVEL_RE: Record<MyExamKind, RegExp> = {
  bac: /bac|terminale/i,
  '9e': /9/,
  concours: /univ/i,
};

/** The readiness scope (utils/examReadiness ScopeExam) of an exam. */
export const scopeExamOf = (exam: Pick<MyExam, 'kind'>): ScopeExam => exam.kind;

/**
 * Catalog entry → belongs to the student's exam. Listed papers only (hidden
 * duplicates are never counted), of the exam's level, and of the série (its
 * own papers + the common "ALL" ones) or the school (by key, never through
 * the "Autres" group). No filière / no school = every paper of the level.
 */
export function scopeFilter(exam: Pick<MyExam, 'kind' | 'track' | 'school'>): (entry: any) => boolean {
  const re = LEVEL_RE[exam.kind];
  return (entry: any) => {
    if (!entry || !isListedExam(entry)) return false;
    if (!re.test(String(entry.level ?? entry.niveau ?? ''))) return false;
    if (exam.kind === 'bac') return paperInTrack(entry, exam.track);
    if (exam.kind === 'concours' && exam.school) return schoolOf(entry)?.key === exam.school;
    return true;
  };
}

/**
 * The readiness scope params (utils/examReadiness ScopeParams) of an exam:
 * only the concours of one school narrows (its school's papers score); the
 * Bac and the 9e keep today's level-wide readiness. No listed check: a result
 * on a since-hidden paper still counts, as today.
 */
export function readinessScopeOf(exam: Pick<MyExam, 'kind' | 'school'>): ScopeParams {
  // Skills of the exam's level only (a Bac chapter never lifts the 9e).
  const skillIn = skillInExam(exam.kind);
  if (exam.kind !== 'concours') return { skillIn };
  const school = exam.school;
  return school ? { levelRe: LEVEL_RE.concours, inScope: (entry: any) => schoolOf(entry)?.key === school, skillIn } : { levelRe: LEVEL_RE.concours, skillIn };
}

// ── 4. The hero: estimate / readiness / countdown ────────────────────────────

/** Gate constants (SPEC §4). */
export const ESTIMATE_MIN_SUBJECTS = 3;
export const ESTIMATE_MIN_COEF_SHARE = 0.6;
export const ESTIMATE_MIN_TOTAL_QUESTIONS = 40;
export const ESTIMATE_MAX_AGE_DAYS = 45;
/** A filière subject at least this heavy with no paper is named under the hero. */
export const EXCLUDED_MIN_COEF = 3;

export type StandingMode = 'estimate' | 'readiness' | 'countdown' | 'none';
export type Standing = { mode: StandingMode; estimate20?: number; pct?: number; excluded: string[] };

type StandingRow = { subject: string; pct: number | null; questions: number; lastAt?: number };

/** A subject's /20 (pct / 5, rounded) once it has ESTIMATE_MIN_QUESTIONS graded questions; else null. */
export function note20Of(pct: number | null | undefined, questions: number): number | null {
  if (pct == null || !Number.isFinite(pct) || !(questions >= ESTIMATE_MIN_QUESTIONS)) return null;
  return Math.round(Math.max(0, Math.min(100, pct)) / 5);
}

/**
 * Which number the hero shows.
 *   estimate   Bac with a filière (non-empty `coefficients`) and the gate:
 *              ≥ 3 subjects with ≥ 10 questions (S*), their coefficients
 *              ≥ 60 % of the filière's subjects that have papers, ≥ 40
 *              questions in all, newest answer ≤ 45 days old.
 *              estimate20 = round(Σ coef × pct/5 / Σ coef) over S*.
 *   readiness  any scored subject (`overall` non-null): pct = overall
 *   countdown  no data, a date is known (`daysLeft` non-null)
 *   none       neither
 * `excluded`: filière subjects with coefficient ≥ 3 that have no paper in
 * scope (Bac Français in LET / SES), for "sans Français"; only when a number
 * is shown. In estimate mode `pct` is also set (the same readiness, for
 * screens that want it).
 */
export function standingOf({ rows, coefficients, paperCounts, overall, daysLeft = null, now = Date.now() }: {
  rows: StandingRow[];
  coefficients: Coefficients;
  /** Listed papers per subject IN SCOPE. */
  paperCounts: Record<string, number>;
  overall: number | null;
  daysLeft?: number | null;
  now?: number;
}): Standing {
  const hasCoef = Object.keys(coefficients ?? {}).length > 0;
  const excludedNow = hasCoef
    ? Object.entries(coefficients)
      .filter(([s, c]) => c >= EXCLUDED_MIN_COEF && !(paperCounts[s] > 0))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .map(([s]) => s)
    : [];

  if (hasCoef) {
    const star = rows.filter((r) => r.pct != null && r.questions >= ESTIMATE_MIN_QUESTIONS && (coefficients[r.subject] ?? 0) > 0);
    const coefStar = star.reduce((n, r) => n + coefficients[r.subject], 0);
    const coefAll = Object.entries(coefficients).reduce((n, [s, c]) => n + (paperCounts[s] > 0 ? c : 0), 0);
    const questions = star.reduce((n, r) => n + r.questions, 0);
    const newest = star.reduce((m, r) => Math.max(m, Number(r.lastAt) || 0), 0);
    const fresh = newest > 0 && now - newest <= ESTIMATE_MAX_AGE_DAYS * 86_400_000;
    if (star.length >= ESTIMATE_MIN_SUBJECTS && coefAll > 0 && coefStar >= ESTIMATE_MIN_COEF_SHARE * coefAll
      && questions >= ESTIMATE_MIN_TOTAL_QUESTIONS && fresh) {
      const sum = star.reduce((n, r) => n + coefficients[r.subject] * ((r.pct as number) / 5), 0);
      return { mode: 'estimate', estimate20: Math.round(sum / coefStar), ...(overall != null ? { pct: overall } : {}), excluded: excludedNow };
    }
  }
  if (overall != null) return { mode: 'readiness', pct: overall, excluded: excludedNow };
  if (daysLeft != null) return { mode: 'countdown', excluded: [] };
  return { mode: 'none', excluded: [] };
}

// ── (d) Subjects ─────────────────────────────────────────────────────────────

/** Listed papers per (normalised) subject in scope; 'Autre' left out. */
export function paperCountsInScope(index: any[] | null | undefined, inScope: (entry: any) => boolean, normalize: (raw: string) => string = normalizeSubject): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of index ?? []) {
    if (!inScope(e)) continue;
    const s = normalize(String(e?.subject ?? ''));
    if (!s || s === 'Autre' || s.includes(',')) continue;
    out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}

/**
 * The scope's subjects that have at least one listed paper, in the ONE
 * subject order (coefficient desc, then name: compareSubjects, R18).
 */
export function subjectsInScope(
  index: any[] | null | undefined,
  inScope: (entry: any) => boolean,
  coefficients: Coefficients = {},
  normalize: (raw: string) => string = normalizeSubject,
  nameOf?: (s: string) => string,
): Array<{ subject: string; papers: number }> {
  const counts = paperCountsInScope(index, inScope, normalize);
  return Object.keys(counts)
    .sort((a, b) => compareSubjects(a, b, coefficients, nameOf))
    .map((subject) => ({ subject, papers: counts[subject] }));
}

// ── (e) Annales ──────────────────────────────────────────────────────────────

export type Annales = { years: Array<{ year: string; count: number }>; modeles: number; total: number };

/** "2022", 2022, "Bac 2022" → "2022"; a "modèle" paper → 'modele'; else null. */
function yearKey(raw: unknown): string | 'modele' | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/mod[eèé]le/i.test(s)) return 'modele';
  const m = s.match(/(19|20)\d{2}/);
  return m ? m[0] : null;
}

/**
 * The scope's listed papers per year, newest first (every year: the screen
 * shows the first 4); "modèle" papers counted apart in `modeles`; `total`
 * = every paper in scope (undated ones included), so it matches the browser.
 */
export function annalesByYear(index: any[] | null | undefined, inScope: (entry: any) => boolean): Annales {
  const by = new Map<string, number>();
  let modeles = 0;
  let total = 0;
  for (const e of index ?? []) {
    if (!inScope(e)) continue;
    total += 1;
    const k = yearKey(e?.year);
    if (k === 'modele') modeles += 1;
    else if (k) by.set(k, (by.get(k) ?? 0) + 1);
  }
  const years = Array.from(by.entries())
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([year, count]) => ({ year, count }));
  return { years, modeles, total };
}

// ── §5 "Au Bac": chapter frequency ───────────────────────────────────────────

export type ChapterFrequency = { chapterId: string; questions: number; papers: number; lastYear: number | null };

/**
 * How often each chapter comes up in the scope's papers of one subject:
 * practisable tagged questions (data/questionChapters, `skip` flags applied),
 * the papers they sit in, and the newest year. Most questions first. The
 * caller keeps only titled chapters with ≥ BAC_MIN questions.
 * `countsOfExam` (examId → chapter → practisable questions) is injectable for tests.
 */
export function chapterFrequency(
  index: any[] | null | undefined,
  inScope: (entry: any) => boolean,
  subject: string,
  countsOfExam: (examId: string) => Record<string, number> = practisableCountsOfExam,
  normalize: (raw: string) => string = normalizeSubject,
): ChapterFrequency[] {
  const acc = new Map<string, ChapterFrequency>();
  for (const e of index ?? []) {
    if (!inScope(e) || normalize(String(e?.subject ?? '')) !== subject) continue;
    const examId = String(e?.exam_id ?? e?.id ?? '');
    if (!examId) continue;
    const y = yearKey(e?.year);
    const year = y && y !== 'modele' ? Number(y) : null;
    for (const [chapterId, n] of Object.entries(countsOfExam(examId) ?? {})) {
      if (!chapterId || !(n > 0)) continue;
      const cur = acc.get(chapterId) ?? { chapterId, questions: 0, papers: 0, lastYear: null };
      cur.questions += n;
      cur.papers += 1;
      if (year != null && (cur.lastYear == null || year > cur.lastYear)) cur.lastYear = year;
      acc.set(chapterId, cur);
    }
  }
  return Array.from(acc.values()).sort((a, b) => b.questions - a.questions
    || (b.lastYear ?? 0) - (a.lastYear ?? 0)
    || a.chapterId.localeCompare(b.chapterId));
}

/** Newest year of a catalog entry (0 when undated / modèle), for "newest first". */
export function entryYear(entry: any): number {
  const k = yearKey(entry?.year);
  return k && k !== 'modele' ? Number(k) : 0;
}
