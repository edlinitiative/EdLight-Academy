/**
 * homeLayout — the pure decisions behind the Accueil tab's Stitch layout
 * (DIRECTION §1/§2). State in, display facts out; no React, no i18n beyond
 * the (fr, ht) pairs the callers pass through `t`.
 *
 * Honesty rules it encodes (founder): every number shown is a real count from
 * the store / catalogue, every date is a real tournament date, and when there
 * is nothing to say the copy says so ("Aucun championnat prévu"), never a
 * placeholder.
 */
import type { ProgressMap } from '../../utils/mastery';
import { GRADE_TO_LEVEL, summarizeCourse, type EvidenceSummary } from '../journey/home/homeJourney';
import type { ArenaTournament, ArenaRegistration } from '../../services/arenaService';

type T = (fr: string, ht: string) => string;

// ---------------------------------------------------------------------------
// Ta progression — three totals over every course with evidence
// ---------------------------------------------------------------------------

export type ProgressTotals = { completed: number; practised: number; mastered: number };

/**
 * Lesson-level facts summed across courses. Each is still one independent
 * statement ("8 terminées", "2 maîtrisées") over distinct lessons — lesson ids
 * are globally unique — so summing per-course counts never double-counts.
 */
export function progressTotals(rows: { summary: EvidenceSummary }[]): ProgressTotals {
  return rows.reduce<ProgressTotals>(
    (acc, r) => ({
      completed: acc.completed + r.summary.completed,
      practised: acc.practised + r.summary.practised,
      mastered: acc.mastered + r.summary.mastered,
    }),
    { completed: 0, practised: 0, mastered: 0 },
  );
}

export const hasEvidence = (p: ProgressTotals) => p.completed + p.practised + p.mastered > 0;

// ---------------------------------------------------------------------------
// Mes cours — the rail
// ---------------------------------------------------------------------------

export type RailCourse = { course: any; summary: EvidenceSummary };

/**
 * The courses the rail shows, in order: enrolled, then any course with saved
 * evidence, then the rest of the student's class (so a student who has not
 * enrolled yet still sees their subjects). "Coming soon" courses never appear.
 * Without a class, only enrolled / worked-in courses — never a guessed level.
 */
export function railCourses(input: {
  courses: any[] | null | undefined;
  enrolledIds: string[];
  mastery: ProgressMap;
  completedByCourse?: Map<string, Set<string>>;
  grade?: string | null;
  limit?: number;
  /** The filière's Bac coefficients (TRACK_COEFFICIENTS[track]): heaviest subject first (R16). */
  coefficients?: Record<string, number> | null;
}): RailCourse[] {
  const level = input.grade ? GRADE_TO_LEVEL[input.grade] : undefined;
  const live = (input.courses || []).filter((c) => c && c.id && !c.comingSoon);
  const enrolled = new Set(input.enrolledIds);
  const rows = live.map((course) => ({
    course,
    summary: summarizeCourse(course, input.mastery, input.completedByCourse?.get(course.id)),
  }));
  const worked = (r: RailCourse) => r.summary.completed + r.summary.practised + r.summary.mastered;
  const rank = (r: RailCourse) => {
    if (enrolled.has(r.course.id)) return 0;
    if (worked(r) > 0) return 1;
    if (level && r.course.level === level) return 2;
    return 9;
  };
  // The rank picks WHICH courses make the cut; the list itself reads by the
  // filière's coefficient, heaviest first (R16), then alphabetically by
  // subject name (the Cours tab's order, r7).
  const co = input.coefficients ?? {};
  const weight = (c: any) => {
    const subject = courseSubjectName(c);
    return subject ? (co[subject] ?? 0) : 0;
  };
  return rows
    .filter((r) => rank(r) < 9)
    .map((r, i) => ({ r, i, k: rank(r) }))
    .sort((a, b) => a.k - b.k || (a.k === 1 ? worked(b.r) - worked(a.r) : 0) || a.i - b.i)
    .map((x) => x.r)
    .slice(0, input.limit ?? 6)
    .sort((a, b) => weight(b.course) - weight(a.course) || compareCourseNames(a.course, b.course));
}

// Course names carry the subject ("Chimie NS1", "Économie NS IV"); the keys
// are TRACK_COEFFICIENTS' canonical subject names.
const SUBJECT_HINTS: Array<[RegExp, string]> = [
  [/chimie|chimi/i, 'Chimie'],
  [/math|matematik/i, 'Mathématiques'],
  [/physique|fizik/i, 'Physique'],
  [/écono|econo|ekono/i, 'Économie'],
  [/histoire|istwa|géo/i, 'Histoire-Géo'],
  [/svt|biologie/i, 'SVT'],
  [/philo/i, 'Philosophie'],
  [/français|franse/i, 'Français'],
  [/anglais|angle/i, 'Anglais'],
  [/espagnol|panyòl/i, 'Espagnol'],
  [/kreyòl|kreyol|créole/i, 'Kreyòl'],
  [/informatique/i, 'Informatique'],
];

/** A course's canonical Bac subject ("Chimie NS1" → "Chimie"), or null. */
export function courseSubjectName(course: any): string | null {
  const name = String(course?.name ?? course?.subject ?? '');
  for (const [re, subject] of SUBJECT_HINTS) if (re.test(name)) return subject;
  return null;
}

/** "Économie NS IV" / "Chimie NS1" / "Physique - NSIII" → "Économie" / "Chimie" / "Physique" (R16: the rail drops the level). */
export function courseTitleWithoutLevel(name?: string | null): string {
  const raw = String(name || '').trim();
  const stripped = raw.replace(/\s*[·\-\/]?\s*\bNS\s?(?:[1-4]|IV|I{1,3})\s*$/i, '').trim();
  return stripped || raw;
}

/** Alphabetical by the course's display name, French collation (É sorts with E). */
export function compareCourseNames(a: any, b: any): number {
  const name = (c: any) => String(c?.name ?? c?.subject ?? '');
  return name(a).localeCompare(name(b), 'fr', { sensitivity: 'base' });
}

/** "4/24 leçons" once work exists, "24 leçons" before; null with no lessons. */
export function railMeta(s: EvidenceSummary, t: T): string | null {
  if (s.total <= 0) return null;
  const unit = s.total > 1 ? t('leçons', 'leson') : t('leçon', 'leson');
  return s.completed > 0 ? `${s.completed}/${s.total} ${unit}` : `${s.total} ${unit}`;
}

// ---------------------------------------------------------------------------
// Arène tile
// ---------------------------------------------------------------------------

export type ArenaTileTarget =
  | { screen: 'ArenaLobby'; tournamentId: string }
  | { screen: 'ArenaLive'; tournamentId: string }
  | { screen: 'ArenaResult'; tournamentId: string }
  | { screen: 'ArenaHub' };

/**
 * What the Arène tile says and where it goes. Same branches as
 * ArenaAnnounceCard (open for sign-up → lobby; registered and mid-event →
 * live; provisional results → result), plus the honest empty state: no event
 * open → "Aucun championnat prévu" and the hub. A start date already behind
 * us is never printed.
 */
export function arenaTile(input: {
  open: ArenaTournament | null | undefined;
  active: ArenaTournament | null | undefined;
  myRegistration: ArenaRegistration | null | undefined;
  now: number;
  t: T;
  formatDate: (ms: number) => string;
}): { line: string; target: ArenaTileTarget; live: boolean; title?: string } {
  const { open, active, myRegistration, now, t } = input;
  const reentry = !open && active && myRegistration ? active : null;
  if (reentry) {
    if (reentry.state === 'provisional') {
      return { title: reentry.title, line: t('Tes résultats sont prêts', 'Rezilta ou yo pare'), target: { screen: 'ArenaResult', tournamentId: reentry.id }, live: false };
    }
    return { title: reentry.title, line: t('En cours, reviens dans l’Arène', 'Li ap fèt, retounen nan Arèn nan'), target: { screen: 'ArenaLive', tournamentId: reentry.id }, live: true };
  }
  if (open) {
    if (open.state === 'doors') {
      return { title: open.title, line: t('Les portes sont ouvertes', 'Pòt yo louvri'), target: { screen: 'ArenaLobby', tournamentId: open.id }, live: true };
    }
    let date = '';
    if (open.startsAt && open.startsAt > now) {
      try { date = input.formatDate(open.startsAt); } catch { date = ''; }
    }
    return {
      title: open.title,
      line: date ? t(`Championnat le ${date}`, `Chanpyona ${date}`) : t('Inscriptions ouvertes', 'Enskripsyon louvri'),
      target: { screen: 'ArenaLobby', tournamentId: open.id },
      live: false,
    };
  }
  return { line: t('Aucun championnat prévu', 'Pa gen chanpyona pwograme'), target: { screen: 'ArenaHub' }, live: false };
}

// ---------------------------------------------------------------------------
// Weekly goal row
// ---------------------------------------------------------------------------

/** 0–100, clamped; a goal of 0 never divides. */
export function goalPercent(done: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / goal) * 100)));
}

// ---------------------------------------------------------------------------
// Pour aujourd'hui — where the missed questions come from
// ---------------------------------------------------------------------------

type ReviewPlaceEntry = { lessonId?: string; subjectCode?: string; unitNo?: number | null } | undefined;

/**
 * The value line of the "N erreurs à revoir" row: the chapters the due
 * questions belong to, most recent first, distinct. A question whose lesson is
 * not in the loaded catalogue falls back to its subject's course name; with
 * nothing known the list is empty (the row then shows its title alone).
 */
export function reviewPlaces(
  dueIds: string[],
  review: Record<string, ReviewPlaceEntry>,
  courses: any[] | undefined,
  courseName: (course: any) => string = (c) => String(c?.name ?? ''),
  /** A bank code with no video course ("CHEM-NSIV"): its readable name. */
  codeName?: (code: string) => string,
): string[] {
  const out: string[] = [];
  const add = (s: string | null | undefined) => {
    const v = String(s ?? '').trim();
    if (v && !out.includes(v)) out.push(v);
  };
  const list = Array.isArray(courses) ? courses : [];
  for (const id of dueIds) {
    const e = review?.[id];
    if (!e) continue;
    let unitTitle: string | null = null;
    if (e.lessonId) {
      for (const c of list) {
        const unit = (Array.isArray(c?.modules) ? c.modules : []).find(
          (u: any) => (u?.lessons || []).some((l: any) => l?.id === e.lessonId),
        );
        if (unit) { unitTitle = unit.title || null; break; }
      }
    }
    if (unitTitle) { add(unitTitle); continue; }
    if (e.subjectCode) {
      // Practice records the bank's course code ("MATH-NSIV"); older entries
      // carry the bare subject ("MATH").
      const code = String(e.subjectCode).toUpperCase();
      const c = list.find((x) => String(x?.code ?? '').toUpperCase() === code)
        ?? list.find((x) => String(x?.subject ?? '').toUpperCase() === code);
      // "Chimie NSIV" → "Chimie NS IV": the pack label glues the level.
      if (!c) { if (codeName) add(codeName(String(e.subjectCode)).replace(/\bNS ?(IV|I{1,3})\b/, 'NS $1')); continue; }
      const unitNo = Number(e.unitNo);
      const mods: any[] = Array.isArray(c?.modules) ? c.modules : [];
      const unit = Number.isFinite(unitNo) && unitNo > 0
        ? (mods.find((u: any) => Number(u?.unit_no) === unitNo) ?? mods[unitNo - 1])
        : null;
      add(unit?.title || courseName(c));
    }
  }
  return out;
}

/**
 * The review row's value line from its places: the chapter when there is
 * one, "3 chapitres" when there are several, nothing when none is known.
 */
export function reviewPlacesLine(places: string[], t: T): string {
  if (places.length === 0) return '';
  if (places.length === 1) return places[0];
  return t(`${places.length} chapitres`, `${places.length} chapit`);
}


import type { TomorrowPreview } from '../../utils/today';

/**
 * A chapter title cut at a word to fit one hero meta line (≤ `max` chars):
 * "Champ magnétique et force de Laplace" → "Champ magnétique". Never cuts
 * mid-word; a trailing connector ("et", "de", "la"…) goes with the cut.
 */
const CONNECTORS = new Set(['et', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'à', 'au', 'aux', 'en', 'sur', 'par', 'pour', 'avec', 'ak', 'nan', 'ou', 'a']);
export function shortChapterTitle(title: string, max = 24): string {
  const s = title.trim();
  if (s.length <= max) return s;
  const words = s.split(/\s+/);
  const out: string[] = [];
  for (const w of words) {
    if ([...out, w].join(' ').length > max) break;
    out.push(w);
  }
  while (out.length > 1 && CONNECTORS.has(out[out.length - 1].toLowerCase().replace(/[’']$/, ''))) out.pop();
  return out.length ? out.join(' ') : words[0];
}

/**
 * The done hero's quiet line, one line under the title (R12, R16 follow-up):
 * "Demain / Nombres complexes"; a long chapter is cut at a word
 * ("Demain / Champ magnétique"). The size is left to Mon plan.
 */
export function tomorrowLine(p: TomorrowPreview | null, isCreole: boolean): string | null {
  if (!p) return null;
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const bits = p.kind === 'bacBlanc' ? [t('Bac blanc', 'Bak blan')]
    : p.kind === 'mock' ? [t('Examen blanc', 'Egzamen blan'), p.chapterTitle]
      : [p.chapterTitle ? shortChapterTitle(p.chapterTitle) : null];
  const rest = bits.filter(Boolean);
  return rest.length ? [t('Demain', 'Demen'), ...rest].join(' / ') : null;
}
