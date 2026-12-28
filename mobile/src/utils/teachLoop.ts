/**
 * Teach on a mistake (R6, 2026-12-28): in practice sets and "Résultat
 * immédiat", a first wrong answer is not the end of the question.
 *
 *   first try wrong     the verdict, the hint, "Réessayer"; the key and the
 *                       explanation stay hidden ("pending")
 *   Réessayer           the answer opens again ("retrying")
 *   second try          right or wrong, the correction now shows in full, key
 *                       included ("final"); "Voir la réponse" gets there too
 *   after the reveal    "Revoir la leçon · N min" when the question's chapter
 *                       maps to a course lesson (lessonForChapter)
 *
 * Only the FIRST try is graded: it alone reaches the skill model, the review
 * pile and the score. The second try is for learning; it would otherwise let
 * a guess-then-fix count as knowing.
 *
 * No second try where it is a giveaway: true/false and any choice question
 * with two options (the second try can't be wrong), written answers graded by
 * the AI (a retry would be a second AI call on a rewrite).
 *
 * Pure; ExamTake keeps the state.
 */
import { chapterIndexOf } from './skillProgress';

export type TeachPhase = 'none' | 'pending' | 'retrying' | 'final';

const MISS = new Set(['incorrect', 'partial']);

/** Number of options of a choice question (object or array), 0 when none. */
function optionCount(q: any): number {
  const o = q?.options;
  if (Array.isArray(o)) return o.filter((x) => String(x ?? '').trim()).length;
  if (o && typeof o === 'object') return Object.values(o).filter((x) => String(x ?? '').trim()).length;
  return 0;
}

/**
 * True when a checked answer earns a second try: it was missed, and a second
 * try is not a giveaway (see header). `aiGraded`: a written answer sent to the
 * AI grader.
 */
export function canRetry(q: any, result: { status?: string } | null | undefined, opts: { aiGraded?: boolean } = {}): boolean {
  if (!q || !result || !MISS.has(String(result.status))) return false;
  if (opts.aiGraded) return false;
  const type = String(q.type ?? '');
  if (type === 'essay' || type === 'true_false') return false;
  const n = optionCount(q);
  if (n > 0 && n <= 2) return false;
  return true;
}

/**
 * Where a question stands in the loop. `retried` = Réessayer was tapped;
 * `second` = the second try's result; `revealed` = "Voir la réponse".
 */
export function teachPhase({ first, eligible, retried, second, revealed }: {
  first: { status?: string } | null | undefined;
  eligible: boolean;
  retried?: boolean;
  second?: { status?: string } | null;
  revealed?: boolean;
}): TeachPhase {
  if (!first) return 'none';
  if (!eligible || revealed || second) return 'final';
  return retried ? 'retrying' : 'pending';
}

/** The answers to grade at submission: the first try wherever a second one replaced it. */
export function answersForGrading<A>(answers: Record<number, A>, firstTry: Record<number, A>): Record<number, A> {
  return { ...answers, ...firstTry };
}

export type LessonLink = { courseId: string; courseName?: string; lessonId: string; minutes: number | null };

/**
 * The lesson to revise for a chapter: the chapter's course module (shared
 * chapter id "<course code>:<unit no>", utils/skillProgress), its first
 * lesson. `minutes` only when the lesson's length is known (a video's
 * duration), never a made-up figure. Null when the chapter has no course.
 */
export function lessonForChapter(chapterId: string | null | undefined, courses: any[] | null | undefined): LessonLink | null {
  const id = String(chapterId ?? '').trim();
  if (!id || !Array.isArray(courses)) return null;
  const ref = chapterIndexOf(courses)[id];
  if (!ref?.courseId || ref.chapterIndex == null) return null;
  const course = courses.find((c) => c?.id === ref.courseId);
  const lesson = course?.modules?.[ref.chapterIndex]?.lessons?.[0];
  if (!lesson?.id) return null;
  const d = Number(lesson.duration);
  const minutes = lesson.type === 'video' && Number.isFinite(d) && d > 0 ? Math.max(1, Math.round(d)) : null;
  return { courseId: String(course.id), ...(course?.name ? { courseName: String(course.name) } : {}), lessonId: String(lesson.id), minutes };
}

/** "Revoir la leçon · 6 min" (minutes only when known). */
export function lessonLinkLabel(minutes: number | null | undefined, isCreole?: boolean): string {
  const base = isCreole ? 'Revize leson an' : 'Revoir la leçon';
  return minutes && minutes > 0 ? `${base} · ${minutes} min` : base;
}

/**
 * Submitting a practice set: with no question answered there is nothing to
 * grade, so the take screen offers "Reprendre" / "Quitter" instead (nothing
 * recorded, the plan day stays open). Real papers keep their own flow.
 */
export function practiceSubmitBlocked({ practice, answered }: { practice: boolean; answered: number }): boolean {
  return practice && answered <= 0;
}
