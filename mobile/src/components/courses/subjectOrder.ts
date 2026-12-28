/**
 * The ONE subject order (R18): the filière's Bac coefficient, heaviest first,
 * then the subject's name (French collation, É with E). Used by Cours "Au Bac
 * par matière", Examens "Matières" and the Cours stills, so the same subjects
 * always read in the same order. With no filière (guest, 9e, Université) the
 * coefficients are empty and the order is simply alphabetical.
 *
 *   trackCoefficients(track)              subject → coefficient ({} when none)
 *   compareSubjects(a, b, co, nameOf?)    the comparator (pure)
 *   bankQuestionCount(quizzes, level)     Cours "Banque de questions" count (pure)
 *   chapterTestCount(courses, ready)      Cours "Tests de chapitre" counts (pure)
 */
import { TRACK_COEFFICIENTS } from '../../config/trackConfig';
import { normalizeCourseCode } from '../journey/practice/practiceScope';
import { itemFromQuizQuestion } from '../journey/practice/session';

export type Coefficients = Record<string, number>;

/** The filière's Bac coefficients by canonical subject name; {} without one. */
export function trackCoefficients(track: string | null | undefined): Coefficients {
  if (!track) return {};
  return ((TRACK_COEFFICIENTS as Record<string, Coefficients>)[track]) ?? {};
}

/** Coefficient desc, then name (fr, base). `nameOf` maps a subject key to its shown name. */
export function compareSubjects(
  a: string,
  b: string,
  co: Coefficients,
  nameOf: (s: string) => string = (s) => s,
): number {
  return (co[b] ?? 0) - (co[a] ?? 0)
    || nameOf(a).localeCompare(nameOf(b), 'fr', { sensitivity: 'base' });
}

/** "CHEM-NSI" / "Chimie NS I" → "NSI"; null when the quiz names no level. */
function quizLevel(quiz: any): string | null {
  const code = normalizeCourseCode(String(quiz?.subject ?? ''));
  const m = code.match(/-(NS(?:IV|III|II|I))$/);
  if (m) return m[1];
  const t = String(quiz?.title ?? '').match(/NS\s*(IV|III|II|I|[1-4])\b/i);
  if (!t) return null;
  const roman: Record<string, string> = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV' };
  return `NS${roman[t[1]] ?? t[1].toUpperCase()}`;
}

/** Distinct questions the bank holds for a class ("NSI"…"NSIV"). Pure. */
export function bankQuestionCount(quizzes: any[] | null | undefined, level: string | null): number {
  if (!level || !Array.isArray(quizzes)) return 0;
  const seen = new Set<string>();
  let anon = 0;
  for (const q of quizzes) {
    if (quizLevel(q) !== level) continue;
    for (const raw of Array.isArray(q?.questions) ? q.questions : []) {
      const it = itemFromQuizQuestion(raw);
      if (!it) continue;
      if (!it.id) { anon += 1; continue; }
      seen.add(it.id);
    }
  }
  return seen.size + anon;
}

/**
 * Chapter tests of a class: `total` = chapters with lessons across its open
 * courses, `open` = those whose test can be taken now (`ready(lessonIds)`).
 * Pure.
 */
export function chapterTestCount(
  courses: any[],
  ready: (lessonIds: string[], course: any) => boolean,
): { total: number; open: number } {
  let total = 0;
  let open = 0;
  for (const c of courses) {
    for (const m of Array.isArray(c?.modules) ? c.modules : []) {
      const ids = (Array.isArray(m?.lessons) ? m.lessons : []).map((l: any) => l?.id).filter(Boolean);
      if (ids.length === 0) continue;
      total += 1;
      if (ready(ids, c)) open += 1;
    }
  }
  return { total, open };
}
