/**
 * "Recommandé pour vous" (Home redesign, 2026-12-28): two real lessons, each
 * with its own video still. Weak chapters first (the coach's workList / skill
 * model), then the next lesson of the courses on the rail. Pure: state in,
 * lesson refs out. Never a lesson the hero already opens, never twice.
 */
import { flatLessons, courseStartTarget, type LessonRef } from '../journey/home/homeJourney';
import type { ProgressMap } from '../../utils/mastery';

export type RecommendInput = {
  courses: any[] | null | undefined;
  /** Weak chapters, most worth working first (chapter ids from the catalogue). */
  weakChapterIds: (string | null | undefined)[];
  /** chapterIndexOf(courses): chapter id → course id + unit index. */
  chapterIndex: Record<string, { courseId?: string; chapterIndex?: number } | undefined>;
  /** The rail's courses, in its order (fallback: their next lesson). */
  railCourseIds: string[];
  completedByCourse: Map<string, Set<string>>;
  mastery: ProgressMap;
  /** The lesson the hero / today row already opens. */
  skipLessonId?: string | null;
  limit?: number;
};

export type Recommendation = { ref: LessonRef; reason: 'weak' | 'next' };

export function recommendedLessons(input: RecommendInput): Recommendation[] {
  const { courses, weakChapterIds, chapterIndex, railCourseIds, completedByCourse, mastery, skipLessonId, limit = 2 } = input;
  if (!courses?.length) return [];
  const byId = new Map(courses.filter(Boolean).map((c) => [String(c.id), c]));
  const out: Recommendation[] = [];
  const seenLessons = new Set<string>(skipLessonId ? [skipLessonId] : []);
  const seenCourses = new Set<string>();
  const push = (ref: LessonRef | null | undefined, reason: Recommendation['reason']) => {
    if (!ref?.lesson?.id || seenLessons.has(ref.lesson.id) || out.length >= limit) return;
    // One per course, so the pair spans two subjects when it can.
    if (seenCourses.has(String(ref.course?.id))) return;
    seenLessons.add(ref.lesson.id);
    seenCourses.add(String(ref.course?.id));
    out.push({ ref, reason });
  };

  for (const id of weakChapterIds) {
    if (out.length >= limit) break;
    const info = id ? chapterIndex[id] : undefined;
    const course = info?.courseId ? byId.get(String(info.courseId)) : undefined;
    if (!course || course.comingSoon || typeof info?.chapterIndex !== 'number') continue;
    const done = completedByCourse.get(String(course.id));
    const inUnit = flatLessons(course).filter((r) => r.unitIndex === info.chapterIndex && !seenLessons.has(r.lesson.id));
    push(inUnit.find((r) => !done?.has(r.lesson.id)) ?? inUnit[0], 'weak');
  }

  for (const id of railCourseIds) {
    if (out.length >= limit) break;
    const course = byId.get(String(id));
    if (!course || course.comingSoon) continue;
    const done = completedByCourse.get(String(course.id));
    const target = courseStartTarget(course, mastery, done ?? null, null);
    let ref = target?.ref ?? null;
    if (ref && seenLessons.has(ref.lesson.id)) {
      // The hero already opens this one: the lesson after it.
      ref = flatLessons(course).find((r) => r.index > ref!.index && !done?.has(r.lesson.id)) ?? null;
    }
    push(ref, 'next');
  }
  return out;
}
