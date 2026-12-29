/**
 * Cours tab + chapter page (P4, Ted's design pack 02-apprendre / 03-cours):
 * the pure data shaping behind the sections, kept out of the screens so each
 * rule (what counts as a chapter, an "Express" lesson, an original series)
 * is tested once. Real catalogue data only: a section with nothing true to
 * show returns an empty list and the screen does not render it.
 */
import { lessonEvidence } from '../journey/home/homeJourney';
import { lessonMinutes } from './courseOutline';
import type { ProgressMap } from '../../utils/mastery';

/** A lesson this short is a "Révision express" video (catalogue: ~50 of 508). */
export const EXPRESS_MAX_MIN = 5;

/**
 * "Les séries originales": EdLight's narrated story series (Histoire d'Haïti),
 * not the class courses (Physique NS III is a course, not a series).
 * Read from the catalogue: an explicit `series` flag on the course wins
 * (true or false); without one, a course of a story subject counts (the
 * catalogue carries no flag yet, so history is the one rule).
 */
const SERIES_SUBJECTS = new Set(['HIST', 'HISTORY', 'HISTOIRE']);

export function isOriginalSeries(course: any): boolean {
  if (typeof course?.series === 'boolean') return course.series;
  return SERIES_SUBJECTS.has(String(course?.subject ?? '').trim().toUpperCase());
}

/**
 * A designed cover image for the course (catalogue `cover`), never a frame
 * auto-picked from a recording: those show the recorder's UI or a blank
 * whiteboard. Empty = render the pastel IllustrationCover.
 */
export function curatedCoverUris(course: any): string[] {
  const u = String(course?.cover ?? '').trim();
  return /^https?:\/\//.test(u) ? [u] : [];
}

/**
 * The sticky chapter-bar crumb: "Mathématiques / NS IV", always with "/",
 * the level stripped from the course name whatever form it was stored in
 * (NS4, NS IV, NSIV, "- NS IV").
 */
export function chapterCrumb(courseName: string, level: string | null | undefined, sep: string): string {
  const name = String(courseName ?? '').trim();
  const LEVEL_RE = /\s*[·/-]?\s*NS\s*(IV|I{1,3}|[1-4])\s*$/i;
  const fromName = name.match(LEVEL_RE)?.[1];
  const subject = name.replace(LEVEL_RE, '').trim() || name;
  const raw = String(level ?? '').trim() || (fromName ? `NS${fromName}` : '');
  const m = raw.match(/^NS\s*(IV|I{1,3}|[1-4])$/i);
  if (!m) return subject;
  const v = m[1].toUpperCase();
  const roman = /^\d$/.test(v) ? ['I', 'II', 'III', 'IV'][Number(v) - 1] : v;
  return `${subject}${sep}NS ${roman}`;
}

const lessonsOf = (unit: any): any[] => (Array.isArray(unit?.lessons) ? unit.lessons.filter((l: any) => l?.id) : []);

/** Chapters that hold at least one lesson (empty shells don't count). */
export function chapterCount(course: any): number {
  const units: any[] = Array.isArray(course?.modules) ? course.modules : [];
  return units.filter((u) => lessonsOf(u).length > 0).length;
}

export function videoCount(course: any): number {
  const units: any[] = Array.isArray(course?.modules) ? course.modules : [];
  return units.reduce((s, u) => s + lessonsOf(u).filter((l) => l.type === 'video' || !!l.videoUrl).length, 0);
}

/** Done = the video watched, or more (practised / mastered). */
export function isLessonDone(lessonId: string, progress: ProgressMap): boolean {
  const ev = lessonEvidence(lessonId, progress);
  return ev === 'completed' || ev === 'practised' || ev === 'mastered';
}

export type ChapterProgress = { done: number; total: number; pct: number };

export function chapterProgress(unit: any, progress: ProgressMap): ChapterProgress {
  const lessons = lessonsOf(unit);
  const done = lessons.filter((l) => isLessonDone(l.id, progress)).length;
  const total = lessons.length;
  return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}

/**
 * The lesson a chapter page leads with (its video hero): the first unfinished
 * video, else the first video, else the first lesson.
 */
export function heroLesson(unit: any, progress: ProgressMap): any | null {
  const lessons = lessonsOf(unit);
  const videos = lessons.filter((l) => !!l.videoUrl);
  return videos.find((l) => !isLessonDone(l.id, progress)) ?? videos[0] ?? lessons[0] ?? null;
}

export type ExpressItem = { course: any; lesson: any; minutes: number; unitIndex: number };

/** Below this a "lesson" is a stub or a units slip, not a revision video. */
export const EXPRESS_MIN_MIN = 2;

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'et', 'd', 'a', 'au', 'aux', 'en', 'un', 'une', 'equation', 'equations']);
/** Content words of a title, accents and small words dropped ("Dérivée de la Tangente" → dérivee, tangente). */
function titleWords(title: string): Set<string> {
  const plain = String(title ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return new Set(plain.split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)));
}
/** Same topic twice: one title's content words all inside the other's. */
export function nearDuplicateTitles(a: string, b: string): boolean {
  const A = titleWords(a); const B = titleWords(b);
  if (A.size < 2 || B.size < 2) return false;
  const [small, big] = A.size <= B.size ? [A, B] : [B, A];
  for (const w of small) if (!big.has(w)) return false;
  return true;
}

/**
 * Short videos (EXPRESS_MIN_MIN–EXPRESS_MAX_MIN) of the given courses,
 * shortest first, one per topic ("Dérivée de la tangente" and "Dérivée et
 * équation de la tangente" are one entry).
 */
export function expressLessons(courses: readonly any[], limit = Infinity): ExpressItem[] {
  const out: ExpressItem[] = [];
  for (const course of courses) {
    const units: any[] = Array.isArray(course?.modules) ? course.modules : [];
    units.forEach((unit, unitIndex) => {
      for (const lesson of lessonsOf(unit)) {
        if (!lesson.videoUrl) continue;
        const m = lessonMinutes(lesson);
        if (m != null && m >= EXPRESS_MIN_MIN && m <= EXPRESS_MAX_MIN) out.push({ course, lesson, minutes: m, unitIndex });
      }
    });
  }
  out.sort((a, b) => a.minutes - b.minutes || String(a.lesson.title).localeCompare(String(b.lesson.title), 'fr'));
  const kept: ExpressItem[] = [];
  for (const it of out) {
    if (kept.some((k) => k.course === it.course && nearDuplicateTitles(k.lesson.title, it.lesson.title))) continue;
    kept.push(it);
  }
  return kept.slice(0, limit);
}

export type LessonKind = 'video' | 'quiz' | 'other';
export function lessonKind(lesson: any): LessonKind {
  if (lesson?.videoUrl || lesson?.type === 'video') return 'video';
  if (lesson?.type === 'quiz') return 'quiz';
  return 'other';
}

/**
 * A chapter row's 44pt art, by what the row is (the pack: video, exercise
 * sheet, activity), so a chapter of seven videos isn't seven identical
 * subject drawings: a watched video shows the check, an unwatched one the
 * video stack, a quiz the exam sheet, anything else the progress climb.
 */
export function lessonArt(lesson: any, progress: ProgressMap): 'done' | 'series' | 'bac' | 'progress' {
  const kind = lessonKind(lesson);
  if (kind === 'video') return isLessonDone(lesson.id, progress) ? 'done' : 'series';
  if (kind === 'quiz') return 'bac';
  return 'progress';
}

/** "Vidéo / 8 min / Terminé", "12 questions", in the given separator. */
export function lessonRowMeta(lesson: any, progress: ProgressMap, isCreole: boolean, sep: string): string {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const kind = lessonKind(lesson);
  const parts: string[] = [];
  if (kind === 'video') {
    parts.push(t('Vidéo', 'Videyo'));
    const m = lessonMinutes(lesson);
    if (m != null && m > 0) parts.push(`${Math.round(m)} min`);
  } else if (kind === 'quiz') {
    const n = Number(lesson?.questionCount) || 0;
    parts.push(n > 0 ? t(`${n} questions`, `${n} kesyon`) : t('Quiz', 'Kiz'));
  } else {
    parts.push(t('Activité', 'Aktivite'));
  }
  if (isLessonDone(lesson.id, progress)) parts.push(t('Terminé', 'Fini'));
  return parts.join(sep);
}

/** "8:00"-style badge from whole minutes ("8 min" when only minutes are known). */
export function durationBadge(minutes: number | null | undefined): string | undefined {
  if (minutes == null || !(minutes > 0)) return undefined;
  return `${Math.round(minutes)} min`;
}
