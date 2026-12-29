/**
 * THE student's subjects (P4-R2, lead decision "one subject source"): the one
 * list behind Accueil "Tes matières", Cours "Mes matières", Cours "Au Bac par
 * matière" and the recommendations, so a learner never sees three different
 * programmes on three tabs.
 *
 *   classLevelOf(grade, courses)   the catalogue class that is "theirs" (NSI…NSIV)
 *   studentSubjects(input)         the subjects, in the one priority order (pure)
 *   hooks/useStudentSubjects       the same list, live (courses + Bac bank + weak chapters)
 *
 * Membership (true data only): a subject is the student's when it has content
 * they can use now:
 *   - a class course (their class level, open, with lessons), or
 *   - for a Bac filière: at least BAC_MIN practisable Bac questions in a
 *     subject of that filière (TRACK_COEFFICIENTS[track]).
 * Order ("weakest / most relevant first"):
 *   1. subjects with chapters to work on (weak > 0) before the others,
 *   2. then the filière's Bac coefficient, heaviest first (R18),
 *   3. then the name (French collation, É with E).
 * Without a filière: weak first, then alphabetical.
 */
import { compareSubjects, trackCoefficients } from '../components/courses/subjectOrder';
import { courseSubjectName, courseTitleWithoutLevel } from '../components/home/homeLayout';

/** A subject with fewer practisable Bac questions than this is not offered (auBac BAC_MIN). */
export const SUBJECT_BAC_MIN = 5;

const LEVEL_ORDER = ['NSI', 'NSII', 'NSIII', 'NSIV'];
/** The student's grade (store) → the catalogue level that is "their" class. Post-Bac revises Terminale. */
const GRADE_TO_LEVEL: Record<string, string> = { NS1: 'NSI', NS2: 'NSII', NS3: 'NSIII', NS4: 'NSIV', POSTBAC: 'NSIV' };

const lessonCount = (c: any): number =>
  (Array.isArray(c?.modules) ? c.modules : []).reduce((s: number, u: any) => s + (Array.isArray(u?.lessons) ? u.lessons.length : 0), 0)
  || Number(c?.videoCount) || 0;

/** An open course with something in it. */
export const isOpenCourse = (c: any): boolean => !!c?.id && !c.comingSoon && lessonCount(c) > 0;

/**
 * The class whose courses are the student's: their grade's level when the
 * catalogue has open courses there, else the first level that does (7e–9e,
 * guests: NS I, what they're headed into). Null with no open course at all.
 */
export function classLevelOf(grade: string | null | undefined, courses: readonly any[] | null | undefined): string | null {
  const open = (courses ?? []).filter(isOpenCourse);
  const has = (lv: string) => open.some((c) => c.level === lv);
  const mine = GRADE_TO_LEVEL[String(grade ?? '')] ?? null;
  if (mine && has(mine)) return mine;
  return LEVEL_ORDER.find(has) ?? null;
}

/** A course's subject key: the canonical Bac subject ("Mathématiques"), else its name without the level. */
export function courseSubjectKey(course: any): string {
  return courseSubjectName(course) ?? courseTitleWithoutLevel(String(course?.name ?? course?.subject ?? '').trim());
}

export type StudentSubject = {
  /** Canonical subject key ("Mathématiques", "Histoire-Géo"): TRACK_COEFFICIENTS / normalizeSubject keys. */
  subject: string;
  /** The class course for this subject (Cours chapter page), or null (Bac questions only). */
  course: any | null;
  /** Practisable Bac questions for the filière (0 when unknown / not a Bac student). */
  bacCount: number;
  /** Bac coefficient in the filière (0 without one). */
  coef: number;
  /** Chapters to work on in this subject (diagnostic work list), 0 when unknown. */
  weak: number;
};

export type StudentSubjectsInput = {
  courses: readonly any[] | null | undefined;
  /** Catalogue class level ("NSIV"); from classLevelOf. */
  classLevel: string | null | undefined;
  /** Bac filière (SMP, SVT, SES, LET, ARTS) or null. */
  track?: string | null;
  /** subject → practisable Bac questions in the filière (auBacSubjects bacSubjectCounts); omit when not a Bac student. */
  bacCounts?: Record<string, number> | null;
  /** subject → chapters to work on (diagnosticSummary workCountBySubject, keyed by normalizeSubject). */
  weakBySubject?: ReadonlyMap<string, number> | Record<string, number> | null;
};

const weakOf = (w: StudentSubjectsInput['weakBySubject'], s: string): number => {
  if (!w) return 0;
  const v = w instanceof Map ? w.get(s) : (w as Record<string, number>)[s];
  return Number(v) > 0 ? Number(v) : 0;
};

/** The comparator of the one order (pure): weak first, coefficient desc, name. */
export function compareStudentSubjects(a: StudentSubject, b: StudentSubject): number {
  return Number(b.weak > 0) - Number(a.weak > 0)
    || compareSubjects(a.subject, b.subject, { [a.subject]: a.coef, [b.subject]: b.coef });
}

/** The student's subjects, in the one order. Pure. */
export function studentSubjects(input: StudentSubjectsInput): StudentSubject[] {
  const co = trackCoefficients(input.track ?? null);
  const hasTrack = Object.keys(co).length > 0;
  const by = new Map<string, StudentSubject>();
  const add = (subject: string): StudentSubject => {
    let row = by.get(subject);
    if (!row) {
      row = { subject, course: null, bacCount: 0, coef: co[subject] ?? 0, weak: weakOf(input.weakBySubject, subject) };
      by.set(subject, row);
    }
    return row;
  };

  if (input.classLevel) {
    for (const c of input.courses ?? []) {
      if (c?.level !== input.classLevel || !isOpenCourse(c)) continue;
      const key = courseSubjectKey(c);
      if (!key) continue;
      const row = add(key);
      // Two courses of one subject in a class: the one with more lessons leads.
      if (!row.course || lessonCount(c) > lessonCount(row.course)) row.course = c;
    }
  }

  if (hasTrack && input.bacCounts) {
    for (const [subject, n] of Object.entries(input.bacCounts)) {
      if (!(subject in co) || !(n >= SUBJECT_BAC_MIN)) continue;
      add(subject).bacCount = n;
    }
  }

  return Array.from(by.values()).sort(compareStudentSubjects);
}
