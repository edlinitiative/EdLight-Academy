/**
 * Cours tab + chapter page (P4, Ted's design pack 02-apprendre / 03-cours):
 * the pure data shaping behind the sections, kept out of the screens so each
 * rule (what counts as a chapter, an "Express" lesson, an original series)
 * is tested once. Real catalogue data only: a section with nothing true to
 * show returns an empty list and the screen does not render it.
 */
import { lessonEvidence } from '../journey/home/homeJourney';
import { lessonMinutes, chapterStills } from './courseOutline';
import { LESSON_HERO_FRAME } from '../../data/lessonHeroFrames';
import { withBoardCover } from './BoardCover';
import { extractYouTubeId } from '../../utils/videoThumb';
import { courseCoverFor } from '../../utils/courseCovers';
import { LESSON_STILL_FRAME } from '../../data/lessonStillFrames';
import type { ProgressMap } from '../../utils/mastery';
import { isBlankStill } from '../../utils/blankStill';
import { displaySubjectText } from '../../utils/subjectName';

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
  const name = displaySubjectText(courseName ?? '').trim();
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

const PART_RE = /^(.*?)[\s\-–—:,(]*\b(?:partie|part|pati)\s*(\d+)\s*\)?\s*$/i;
const plainStem = (t: string) => [...titleWords(t)].join(' ');

/**
 * A lesson row's short title (R4): "Partie 4" ONLY when the lesson title is
 * literally the chapter's name plus a part number ("Nombres Complexes
 * (Partie 4)" in "Les Nombres Complexes"). Any other title, including
 * "Produit de Vecteurs (Partie 2)" in "Vecteurs et Produit Scalaire", is a
 * real title and is kept whole. The full title stays for accessibility and
 * the player. Pure.
 */
export function lessonShortTitle(lesson: any, _siblings: readonly any[], chapterTitle: string | null | undefined, isCreole = false): string {
  const title = String(lesson?.title ?? '').trim();
  const m = title.match(PART_RE);
  if (!m || !m[1].trim()) return title;
  const stem = plainStem(m[1]);
  const literal = !!stem && stem === plainStem(String(chapterTitle ?? ''));
  return literal ? `${isCreole ? 'Pati' : 'Partie'} ${Number(m[2])}` : title;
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
 * A chapter row's 44pt art (R2, one meaning per picture): a video or an
 * activity shows the course's subject drawing (the pack's lesson rows; the
 * video-stack drawing means "Séries originales" only), a quiz the staircase
 * (tests); the screen draws both in the subject's tone. A watched lesson
 * keeps its art, dimmed with a small check (CoursParts LessonTile), never a
 * separate green "done" drawing.
 */
export function lessonArt(lesson: any, _progress?: ProgressMap): 'subject' | 'progress' {
  return lessonKind(lesson) === 'quiz' ? 'progress' : 'subject';
}

/** "Vidéo / 8 min / Terminé", "12 questions", in the given separator.
 * `withDone` false: the screen shows "Terminé" itself (StatusTag). */
export function lessonRowMeta(lesson: any, progress: ProgressMap, isCreole: boolean, sep: string, withDone = true): string {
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
  if (withDone && isLessonDone(lesson.id, progress)) parts.push(t('Terminé', 'Fini'));
  return parts.join(sep);
}

/** "8:00"-style badge from whole minutes ("8 min" when only minutes are known). */
export function durationBadge(minutes: number | null | undefined): string | undefined {
  if (minutes == null || !(minutes > 0)) return undefined;
  return `${Math.round(minutes)} min`;
}

/**
 * A chapter's lesson count: "3/7 leçons" once a lesson is done OR the
 * chapter is "En progrès" (R2: a state that claims progress says how far),
 * else "7 leçons". Pure.
 */
export function chapterLessonsLabel(p: ChapterProgress, inProgress: boolean, isCreole: boolean): string {
  const unit = isCreole ? 'leson' : (p.total > 1 ? 'leçons' : 'leçon');
  return p.done > 0 || inProgress ? `${p.done}/${p.total} ${isCreole ? 'leson' : 'leçons'}` : `${p.total} ${unit}`;
}

/* ── Real stills (owner direction 2026-12-28: thumbnails as main showed them) ── */

/**
 * Videos whose every YouTube still is unusable (app UI instead of the
 * board): Math NS I "Règles de Calcul" (the iPad colour-picker menu for its
 * whole length). Kept on top of the scanned table below so a re-scan can't
 * bring it back. Their rows fall back to the course's hand-picked cover.
 */
export const BAD_STILL_VIDEO_IDS: ReadonlySet<string> = new Set(['4IDBpPt0DMQ']);

const YT_ID = /i\.ytimg\.com\/vi(?:_webp)?\/([^/]+)\/([^/.]+)/;

/**
 * A still URL we must not show: a denylisted video, or a frame the scan
 * found bad (colour picker, blank board) when the table chose another. Pure.
 */
export function isBadStill(uri: string | null | undefined): boolean {
  const m = String(uri ?? '').match(YT_ID);
  if (!m) return false;
  const [, id, frame] = m;
  if (BAD_STILL_VIDEO_IDS.has(id)) return true;
  // maxres* frames are the hand-picked covers (checked by eye), never auto.
  if (/^maxres/.test(frame) || !(id in LESSON_STILL_FRAME)) return false;
  const good = LESSON_STILL_FRAME[id];
  // The table's frame (and the 16:9 safe floor that backs up hq720) only.
  return good == null || !(frame === good || (good === 'hq720' && frame === 'mqdefault'));
}

/**
 * A lesson video's own usable frames: the scanned good frame
 * (data/lessonStillFrames), else, for a video the scan has not seen, the
 * mid-video frame then the sharp-to-safe walk. [] = no usable frame.
 */
function ownStills(lesson: any): string[] {
  const id = extractYouTubeId(lesson?.videoUrl);
  if (!id || BAD_STILL_VIDEO_IDS.has(id)) return [];
  if (id in LESSON_STILL_FRAME) {
    const f = LESSON_STILL_FRAME[id];
    if (!f) return [];
    const u = `https://i.ytimg.com/vi/${id}/${f}.jpg`;
    return f === 'hq720' ? [u, `https://i.ytimg.com/vi/${id}/mqdefault.jpg`] : [u];
  }
  return chapterStills(lesson).filter((u) => !isBadStill(u));
}

/** A course's picked cover (utils/courseCovers, BoardCover EXTRA_COVERS), or null. */
function pickedCover(course: any): string | null {
  return courseCoverFor(course) ?? withBoardCover(course, [])[0] ?? null;
}

/**
 * A course's board stills: the hand-picked cover first, then the first
 * lesson whose scanned frame is usable (never an opening colour-picker or a
 * blank board). Pure.
 */
export function courseStills(course: any): string[] {
  const cover = pickedCover(course);
  for (const unit of Array.isArray(course?.modules) ? course.modules : []) {
    for (const l of Array.isArray(unit?.lessons) ? unit.lessons : []) {
      const own = l?.videoUrl ? ownStills(l).filter((u) => !isBlankStill(u)) : [];
      if (own.length > 0) return cover ? [cover, ...own.filter((u) => u !== cover)] : own;
    }
  }
  return cover ? [cover] : [];
}

/**
 * A lesson's stills: its own usable frame; a video with none gives way to
 * the course's stills. [] = no real image (the caller draws the pastel
 * IllustrationCover). Pure.
 */
export function lessonStills(lesson: any, course?: any): string[] {
  const own = lesson?.videoUrl ? ownStills(lesson) : [];
  if (own.length > 0) return own;
  return lesson?.videoUrl && course ? courseStills(course) : [];
}

/**
 * The chapter hero's stills (R4): the video's calmest usable frame
 * (data/lessonHeroFrames) first, then the row stills. A lesson whose own
 * still is near-blank keeps the row rule (the pastel cover), so the hero and
 * its row never disagree. Pure.
 */
export function heroStills(lesson: any, course?: any): string[] {
  const rows = lessonStills(lesson, course);
  const id = extractYouTubeId(lesson?.videoUrl);
  const f = id ? LESSON_HERO_FRAME[id] : undefined;
  if (!id || !f || BAD_STILL_VIDEO_IDS.has(id) || rows.some((u) => isBlankStill(u) && u.includes(`/${id}/`))) return rows;
  const hero = `https://i.ytimg.com/vi/${id}/${f}.jpg`;
  return [hero, ...rows.filter((u) => u !== hero)];
}

