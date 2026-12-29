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
 *   rankAskedChapters  MB2: the chapters most worth the student's time
 *                      (coefficient × share × need), Home and Mon Bac
 *   subjectMark        MB2: a subject's "≈ 12 /20" / "≈ 62 %" / nothing
 *   levelLabel(Line)   MB2: "Mon niveau" (/ "sans Français") everywhere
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
import { subjectLabel } from './subjectName';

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
 * subject order (coefficient desc, then name: compareSubjects, R18); without
 * coefficients, most papers first (MB2).
 */
export function subjectsInScope(
  index: any[] | null | undefined,
  inScope: (entry: any) => boolean,
  coefficients: Coefficients = {},
  normalize: (raw: string) => string = normalizeSubject,
  nameOf?: (s: string) => string,
): Array<{ subject: string; papers: number }> {
  const counts = paperCountsInScope(index, inScope, normalize);
  const hasCoef = Object.keys(coefficients ?? {}).length > 0;
  // MB2: no coefficients (9e, concours) → most papers first, like the Bac's
  // heaviest first; then the one order.
  return Object.keys(counts)
    .sort((a, b) => (hasCoef ? 0 : counts[b] - counts[a]) || compareSubjects(a, b, coefficients, nameOf))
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

export type ChapterFrequency = {
  chapterId: string; questions: number; papers: number; lastYear: number | null;
  /** MB2: the questions split by paper kind (official sessions vs "modèle" papers). */
  official?: number; modele?: number;
};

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
    const modele = paperKindOf(e) === 'modele';
    for (const [chapterId, n] of Object.entries(countsOfExam(examId) ?? {})) {
      if (!chapterId || !(n > 0)) continue;
      const cur = acc.get(chapterId) ?? { chapterId, questions: 0, papers: 0, lastYear: null, official: 0, modele: 0 };
      cur.questions += n;
      cur.papers += 1;
      if (modele) cur.modele = (cur.modele ?? 0) + n; else cur.official = (cur.official ?? 0) + n;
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

/** A model / practice paper's title: "Texte modèle", "Tèks modèl", "Sujet type", "Examen blanc", "Simulation". */
const MODELE_TITLE_RE = /\bmod[eèé]les?\b|\bmod[eèé]l\b|\b(?:texte|sujet)[\s-]+type\b|\bexamen[\s-]+blanc\b|\bsimulation\b/i;

/**
 * "modele" for a model / practice paper, "officiel" for a real session's.
 * MB4 (6), from the catalogue's own fields: the title says so ("Texte
 * modèle", "Tèks modèl", "Examen blanc", "Simulation"), or a Bac paper is
 * filed under the year "modèle" (the importer sets it from the source file,
 * "maths-modele-ses.pdf"). Outside the Bac the year "modèle" only means
 * undated (9e compilations "non daté", concours "année non indiquée"): those
 * are official papers. Nicknames ("Turing", "Kurt", "Happy") are Exam
 * Haiti's file names for official papers, never a model signal.
 */
export function paperKindOf(entry: any): 'officiel' | 'modele' {
  if (MODELE_TITLE_RE.test(String(entry?.exam_title ?? ''))) return 'modele';
  const level = String(entry?.level ?? entry?.niveau ?? '');
  if (yearKey(entry?.year) === 'modele' && (!level || LEVEL_RE.bac.test(level))) return 'modele';
  return 'officiel';
}

const SESSION_MONTHS: Array<[RegExp, string, string]> = [
  [/\bjanvier\b/i, 'Janvier', 'Janvye'], [/\bf[ée]vrier\b/i, 'Février', 'Fevriye'], [/\bmars\b/i, 'Mars', 'Mas'],
  [/\bavril\b/i, 'Avril', 'Avril'], [/\bmai\b/i, 'Mai', 'Me'], [/\bjuin\b/i, 'Juin', 'Jen'], [/\bjuillet\b/i, 'Juillet', 'Jiyè'],
  [/\bao[uû]t\b/i, 'Août', 'Out'], [/\bseptembre\b/i, 'Septembre', 'Septanm'], [/\boctobre\b/i, 'Octobre', 'Oktòb'],
  [/\bnovembre\b/i, 'Novembre', 'Novanm'], [/\bd[ée]cembre\b/i, 'Décembre', 'Desanm'],
];

/** A paper's session month ("Juillet", "Décembre") from its `session` field or title; null when unknown. */
export function paperSessionOf(entry: any, t: T = FR): string | null {
  const hay = `${String(entry?.session ?? '')} ${String(entry?.exam_title ?? '')}`;
  for (const [re, fr, ht] of SESSION_MONTHS) if (re.test(hay)) return t(fr, ht);
  return null;
}

// ── MB2 (2): per-subject marks ───────────────────────────────────────────────

type T = (fr: string, ht: string) => string;
const FR: T = (fr) => fr;

/** A subject shows a /20 only from this many answered questions (estimate mode). */
export const SUBJECT_NOTE_MIN_QUESTIONS = 20;
/** Below this many, a subject shows no number at all. */
export const SUBJECT_PCT_MIN_QUESTIONS = 10;

/** A subject's displayed /20: the 20-question gate (the hero's own gate stays note20Of). */
export function subjectNote20(pct: number | null | undefined, questions: number): number | null {
  if (!(questions >= SUBJECT_NOTE_MIN_QUESTIONS)) return null;
  return note20Of(pct, questions);
}

export type SubjectMark = { value: string; unit: ' /20' | ' %'; bar: number; kind: '20' | 'pct'; spoken: string };

/**
 * What a subject shows (tile, list, subject page, spoken label), always "≈":
 * "≈ 12 /20" in estimate mode with ≥ 20 answered questions, else "≈ 62 %"
 * with ≥ 10, else nothing. Light mode ('none') shows nothing.
 */
export function subjectMark(s: { pct: number | null | undefined; questions: number }, mode: StandingMode | 'none', t: T = FR): SubjectMark | null {
  if (mode === 'none' || mode === 'countdown') return null;
  if (s.pct == null || !Number.isFinite(s.pct) || !(s.questions >= SUBJECT_PCT_MIN_QUESTIONS)) return null;
  const n20 = mode === 'estimate' ? subjectNote20(s.pct, s.questions) : null;
  if (n20 != null) {
    return { value: `≈ ${n20}`, unit: ' /20', bar: n20 * 5, kind: '20', spoken: t(`environ ${n20} sur 20`, `anviwon ${n20} sou 20`) };
  }
  const pct = Math.round(Math.max(0, Math.min(100, s.pct)));
  return { value: `≈ ${pct}`, unit: ' %', bar: pct, kind: 'pct', spoken: t(`environ ${pct} pour cent`, `anviwon ${pct} pousan`) };
}

// ── MB2 (3): one name ────────────────────────────────────────────────────────

/** The standing's one name on every screen (Home hero and strip, Mon Bac, Profil). */
export const levelLabel = (t: T = FR) => t('Mon niveau', 'Nivo mwen');

/** "sans Français" (several: "sans Français, Philosophie"), '' when nothing is left out. */
export function excludedNote(excluded: string[] | null | undefined, t: T = FR, nameOf: (s: string) => string = subjectLabel): string {
  const list = (excluded ?? []).filter(Boolean);
  if (!list.length) return '';
  return `${t('sans', 'san')} ${list.map(nameOf).join(', ')}`;
}

/** "Mon niveau / sans Français", or "Mon niveau". */
export function levelLabelLine(excluded: string[] | null | undefined, t: T = FR, sep = ' / ', nameOf?: (s: string) => string): string {
  const note = excludedNote(excluded, t, nameOf);
  return note ? `${levelLabel(t)}${sep}${note}` : levelLabel(t);
}

// ── MB2 (1): most-asked chapters, ranked for the student ─────────────────────

export type ChapterNeed = 'new' | 'weak' | 'refresh' | 'learning' | 'mastered';
export type RankedChapter = {
  chapterId: string;
  /** The paper subject (practice is built from it). */
  subject: string;
  /** The subject to show (icon + name): a PHYS-/CHEM- chapter is Physique / Chimie even on a 9e SVT paper. */
  displaySubject: string;
  title: string;
  questions: number;
  papers: number;
  lastYear: number | null;
  state: Exclude<ChapterNeed, 'mastered'>;
  score: number;
};

/** "modèle" papers count half as much as official sessions. */
export const MODELE_WEIGHT = 0.5;
/**
 * MB4 (1): measured gaps lead, untested chapters follow: a never-tried
 * chapter weighs below a weak one.
 */
export const NEED_WEIGHT: Record<ChapterNeed, number> = { new: 0.6, weak: 1, refresh: 1, learning: 0.5, mastered: 0 };
/** A subject's chapter share counts fully once its papers ask this many questions; below, it shrinks (7 questions → 7/60). */
export const SHARE_FULL_AT = 60;
/** A subject contributes chapters only with at least this many papers that carry questions in scope. */
export const SUBJECT_MIN_PAPERS = 3;

/** The subject a chapter is shown under: its id's discipline first (PHYS → Physique, CHEM → Chimie). */
export function chapterDisplaySubject(chapterId: string, fallback: string): string {
  const id = String(chapterId ?? '').toUpperCase();
  if (id.startsWith('PHYS-')) return 'Physique';
  if (id.startsWith('CHEM-')) return 'Chimie';
  return fallback;
}

/** "Grammaire et conjugaison (anglais)" → "Grammaire et conjugaison": the subject is in the meta line. */
export function chapterTitleClean(title: string): string {
  const t = String(title ?? '').trim();
  const out = t.replace(/\s*\((anglais|espagnol|français|francais|kreyòl|kreyol|créole|philosophie|économie|economie)\)\s*$/i, '').trim();
  return out || t;
}

/** "Physique (forces, pression)" under Physique → "Forces, pression" (the subject is in the meta line). */
export function titleWithoutSubject(title: string, subject: string): string {
  const m = String(title ?? '').match(/^(.+?)\s*\((.+)\)\s*$/);
  if (!m || m[1].trim().toLowerCase() !== String(subject ?? '').trim().toLowerCase()) return title;
  const inner = m[2].trim();
  return inner ? inner.charAt(0).toUpperCase() + inner.slice(1) : title;
}

/**
 * The chapters most worth the student's time before the exam (Home's final
 * week and Mon Bac's "Chapitres fréquents" use this one ranking):
 *
 *   score = coefficient × the chapter's share of its subject's questions
 *           (all the subject's questions in scope, official papers 1,
 *           "modèle" ½; the share shrinks below SHARE_FULL_AT questions)
 *           × need
 *   need  = 1 for weak / refresh, 0.6 for new (never tried), ½ for
 *           learning; mastered chapters drop
 *   a subject needs SUBJECT_MIN_PAPERS papers with questions (MB4)
 *
 * Without coefficients (9e, concours) a subject weighs its paper count. At
 * most `perSubject` per subject and `max` in all; only titled chapters with
 * at least `min` practisable questions (a set must exist).
 */
export function rankAskedChapters(input: {
  bySubject: Array<{ subject: string; rows: ChapterFrequency[] }>;
  coefficients: Coefficients;
  /**
   * Every question the scope's papers of each subject ask (subjectQuestionTotals,
   * "modèle" ½): the share's denominator, so a subject whose papers are mostly
   * untagged (essays) is not read as "one chapter = the whole subject". Missing
   * → the subject's tagged questions.
   */
  subjectTotals?: Record<string, number>;
  /** Listed papers per subject in scope (the weight without coefficients). */
  paperCounts?: Record<string, number>;
  /**
   * MB4 (1): papers WITH questions per subject in scope (subjectQuestionPapers):
   * a subject with fewer than SUBJECT_MIN_PAPERS contributes nothing. Missing
   * → no paper gate (tests, callers without the index).
   */
  subjectPapers?: Record<string, number>;
  /** The paper gate (default SUBJECT_MIN_PAPERS). */
  minPapers?: number;
  stateOf: (chapterId: string) => ChapterNeed;
  titleOf: (chapterId: string) => string | null | undefined;
  min?: number;
  max?: number;
  perSubject?: number;
}): RankedChapter[] {
  const { bySubject, coefficients, subjectTotals = {}, paperCounts = {}, subjectPapers, minPapers = SUBJECT_MIN_PAPERS, stateOf, titleOf, min = 1, max = 10, perSubject = 3 } = input;
  const hasCoef = Object.keys(coefficients ?? {}).length > 0;
  const weighted = (r: ChapterFrequency) => (r.official ?? (r.questions - (r.modele ?? 0))) + MODELE_WEIGHT * (r.modele ?? 0);
  const seen = new Set<string>();
  const all: RankedChapter[] = [];
  for (const { subject, rows } of bySubject) {
    const weight = hasCoef ? coefficients[subject] ?? 0 : paperCounts[subject] ?? 0;
    if (!(weight > 0)) continue;
    if (subjectPapers && !((subjectPapers[subject] ?? 0) >= minPapers)) continue;
    const total = Math.max(rows.reduce((n, r) => n + weighted(r), 0), subjectTotals[subject] ?? 0);
    if (!(total > 0)) continue;
    // MB4 (1): a thin subject's share shrinks (share × min(1, total / 60)), so
    // "the only chapter of 7 questions" never reads as "the whole subject".
    const denom = Math.max(total, SHARE_FULL_AT);
    const mine: RankedChapter[] = [];
    for (const r of rows) {
      if (!r.chapterId || seen.has(r.chapterId) || !(r.questions >= min)) continue;
      const title = chapterTitleClean(String(titleOf(r.chapterId) ?? '').trim());
      if (!title) continue;
      const state = stateOf(r.chapterId);
      const need = NEED_WEIGHT[state] ?? 0;
      if (!(need > 0)) continue;
      const displaySubject = chapterDisplaySubject(r.chapterId, subject);
      mine.push({
        chapterId: r.chapterId, subject, displaySubject, title: titleWithoutSubject(title, displaySubject),
        questions: r.questions, papers: r.papers, lastYear: r.lastYear ?? null,
        state: state as RankedChapter['state'], score: weight * (weighted(r) / denom) * need,
      });
    }
    mine.sort(byScore);
    for (const c of mine.slice(0, perSubject)) { seen.add(c.chapterId); all.push(c); }
  }
  return all.sort(byScore).slice(0, max);
}

function byScore(a: RankedChapter, b: RankedChapter): number {
  return b.score - a.score || b.questions - a.questions || (b.lastYear ?? 0) - (a.lastYear ?? 0) || a.chapterId.localeCompare(b.chapterId);
}

/**
 * Questions per subject over the scope's listed papers (the index's
 * `_questionCount`), "modèle" papers at MODELE_WEIGHT: rankAskedChapters'
 * share denominator.
 */
export function subjectQuestionTotals(index: any[] | null | undefined, inScope: (entry: any) => boolean, normalize: (raw: string) => string = normalizeSubject): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of index ?? []) {
    if (!inScope(e)) continue;
    const s = normalize(String(e?.subject ?? ''));
    const n = Number(e?._questionCount);
    if (!s || !(n > 0)) continue;
    out[s] = (out[s] ?? 0) + n * (paperKindOf(e) === 'modele' ? MODELE_WEIGHT : 1);
  }
  return out;
}

/** Papers per subject in scope that carry at least one question (the index's `_questionCount`): rankAskedChapters' paper gate. */
export function subjectQuestionPapers(index: any[] | null | undefined, inScope: (entry: any) => boolean, normalize: (raw: string) => string = normalizeSubject): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of index ?? []) {
    // An entry without the count (older index) is not taken as empty.
    if (!inScope(e) || (e?._questionCount != null && !(Number(e._questionCount) > 0))) continue;
    const s = normalize(String(e?.subject ?? ''));
    if (!s) continue;
    out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}

// ── MB4 (3) / (5): one unit, one chapter number ──────────────────────────────

/** The Matières sheet header's rule: a subject shows % until it has 20 answers (then /20 in estimate mode). */
export const subjectUnitRule = (t: T = FR) => t(
  `% tant que moins de ${SUBJECT_NOTE_MIN_QUESTIONS} réponses`,
  `% toutotan mwens pase ${SUBJECT_NOTE_MIN_QUESTIONS} repons`,
);

/**
 * A chapter's ONE number app-wide (MB4 (5)): the student's own answers on it,
 * "0/3 justes" (right / really answered, skips left out), from the skill
 * record. Null when never answered.
 */
export function chapterRight(rec: { n?: number; correct?: number; skipped?: number } | null | undefined): { correct: number; total: number } | null {
  if (!rec) return null;
  const total = Math.max(0, (Number(rec.n) || 0) - (Number(rec.skipped) || 0));
  if (!(total > 0)) return null;
  return { correct: Math.max(0, Math.min(total, Number(rec.correct) || 0)), total };
}
export function chapterRightLabel(rec: { n?: number; correct?: number; skipped?: number } | null | undefined, t: T = FR): string | null {
  const r = chapterRight(rec);
  return r ? t(`${r.correct}/${r.total} justes`, `${r.correct}/${r.total} bon`) : null;
}

/** "21 questions au Bac" / "au 9e AF" / "au concours" (the chapter's frequency, as meta). */
export function askedLabel(n: number, kind: MyExamKind, t: T = FR): string {
  const where = kind === 'bac' ? t('au Bac', 'nan Bak') : kind === '9e' ? t('au 9e AF', 'nan 9yèm AF') : t('au concours', 'nan konkou');
  const q = n === 1 ? t('question', 'kesyon') : t('questions', 'kesyon');
  return `${n} ${q} ${where}`;
}

/** The meter's target tick, in the mark's unit: "Objectif 16" (/20) or "Objectif 80 %"; null when unknown. */
export function targetLabel(kind: '20' | 'pct' | null | undefined, target20: number | null | undefined, targetPct: number | null | undefined, t: T = FR): string | null {
  const word = t('Objectif', 'Objektif');
  if (kind === '20') return typeof target20 === 'number' && target20 > 0 ? `${word} ${target20}` : null;
  if (kind === 'pct') return typeof targetPct === 'number' && targetPct > 0 ? `${word} ${Math.round(targetPct)} %` : null;
  return null;
}
