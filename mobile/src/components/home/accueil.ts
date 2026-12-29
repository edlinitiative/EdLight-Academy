/**
 * Accueil (P4, Ted's design pack 01-accueil): the pure pieces of the screen.
 *
 *   homeTodayTask   today's plan task, read from the SAME selector Mon plan
 *                   uses (useStudyCalendar().todayItem) and titled the way
 *                   Mon plan titles its day row, so the two never disagree
 *                   (bug 2026-12-28: Home "Nombres complexes" vs Mon plan
 *                   "Aujourd'hui: Économie").
 *   weekAccuracy    "78 % / +12 points": right answers over the last 7 days
 *                   from the skill model's attempts, and the change on the
 *                   7 days before. Null below MIN_ANSWERS (no fake number).
 *   greetingLine / schoolClassLine
 *   weakRowMeta     the next action's meta: the real success rate, else the
 *                   subject (never a hard-coded "5 questions ciblées")
 */
import type { CalendarItem } from '../../utils/studyCalendar';
import type { SkillRecord } from '../../utils/skills';

type T = (fr: string, ht: string) => string;

export type HomeTodayTask = {
  kind: CalendarItem['kind'];
  /** Mon plan's day-row title: the subject on a practice day, else the kind. */
  title: string;
  /** "Entraînement du jour / 10 questions / 15 min"; "Fait / 8/10" once done. */
  meta: string | null;
  done: boolean;
};

/** Mon plan's day-row title (StudyPlanScreen rowTitleOf), shared so Home says the same. */
export function planDayTitle(item: Pick<CalendarItem, 'kind' | 'subject'>, t: T, nameOf: (s: string) => string, is9e = false): string {
  if (item.kind === 'practice' && item.subject) return nameOf(item.subject);
  if (item.kind === 'practice') return t('Entraînement', 'Antrènman');
  if (item.kind === 'mock') return t('Examen blanc', 'Egzamen blan');
  if (item.kind === 'bacBlanc') return is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan');
  return t('Repos', 'Repo');
}

export function homeTodayTask(input: {
  item: CalendarItem | null | undefined;
  done: boolean;
  /** Today's daily result once finished (practice days). */
  result?: { correct: number; total: number } | null;
  /** Today's real daily size (useStudyCalendar daily / todayDailySize). */
  size?: { count: number; minutes: number } | null;
  t: T;
  nameOf: (s: string) => string;
  is9e?: boolean;
}): HomeTodayTask | null {
  const { item, done, result, size, t, nameOf, is9e } = input;
  if (!item) return null;
  const title = planDayTitle(item, t, nameOf, is9e);
  let meta: string | null;
  if (done) {
    meta = [t('Fait', 'Fèt'), result && result.total > 0 ? `${result.correct}/${result.total}` : null].filter(Boolean).join(' / ');
  } else if (item.kind === 'practice') {
    // Only known values: the day's real size, else the plan item's own count.
    // No invented default (a "10 questions" fallback printed a number nobody set).
    const count = size?.count ?? item.questions ?? null;
    const minutes = size?.minutes ?? item.minutes;
    meta = [
      t('Entraînement du jour', 'Antrènman jodi a'),
      count != null && count > 0 ? t(`${count} questions`, `${count} kesyon`) : null,
      minutes ? durationLabel(minutes) : null,
    ].filter(Boolean).join(' / ');
  } else if (item.kind === 'mock') {
    meta = [item.subject ? nameOf(item.subject) : null, item.minutes ? durationLabel(item.minutes) : null].filter(Boolean).join(' / ');
  } else if (item.kind === 'bacBlanc') {
    meta = t('Toutes les matières', 'Tout matyè yo');
  } else {
    meta = null;
  }
  return { kind: item.kind, title, meta: meta || null, done };
}

/** "15 min", "2 h", "1 h 30", from a real minute count. */
export function durationLabel(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

export const MIN_ANSWERS = 5;
const DAY = 24 * 60 * 60 * 1000;

export type WeekAccuracy = { pct: number; answers: number; delta: number | null };

/**
 * Right answers over the last 7 days, from every skill's recent attempts. A
 * question recorded under both its chapter and its subject counts once
 * (deduped by question + time). The delta compares with the 7 days before,
 * only when both weeks have MIN_ANSWERS answers.
 */
export function weekAccuracy(skills: Record<string, SkillRecord> | null | undefined, now: number): WeekAccuracy | null {
  if (!skills) return null;
  const seen = new Set<string>();
  let n = 0; let c = 0; let pn = 0; let pc = 0;
  for (const rec of Object.values(skills)) {
    for (const a of rec?.recent ?? []) {
      if (!a || typeof a.t !== 'number') continue;
      const key = `${a.q}|${a.t}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const age = now - a.t;
      if (age < 0) continue;
      if (age < 7 * DAY) { n += 1; c += a.c ? 1 : 0; } else if (age < 14 * DAY) { pn += 1; pc += a.c ? 1 : 0; }
    }
  }
  if (n < MIN_ANSWERS) return null;
  const pct = Math.round((c / n) * 100);
  const delta = pn >= MIN_ANSWERS ? pct - Math.round((pc / pn) * 100) : null;
  return { pct, answers: n, delta };
}

/** "Bonjour, Samuel." / "Bonjour." (guest, or no name on the account). */
export function greetingLine(firstName: string | null | undefined, t: T): string {
  const name = String(firstName ?? '').trim();
  return name ? t(`Bonjour, ${name}.`, `Bonjou, ${name}.`) : t('Bonjour.', 'Bonjou.');
}

/** "Collège Saint-Louis / NS IV": the parts that exist, else null. */
export function schoolClassLine(school: string | null | undefined, grade: string | null | undefined): string | null {
  return [school, grade].map((s) => String(s ?? '').trim()).filter(Boolean).join(' / ') || null;
}

/**
 * Meta under Ta progression's next action (a weak chapter): its real success
 * rate when answers exist, else the subject's name. The set's length is not
 * shown: the runner asks for up to 5 but serves what the bank holds.
 */
export function weakRowMeta(row: { pct?: number | null; n?: number | null; subject?: string | null }, t: T, nameOf: (s: string) => string): string | null {
  if (row.pct != null && (row.n ?? 0) > 0) return t(`${row.pct} % de réussite`, `${row.pct} % reyisit`);
  return row.subject ? nameOf(row.subject) : null;
}

/**
 * Accueil "Mes cours" from the one subject source (P4-R2): keep only the rail
 * rows whose course is the student's course for that subject (utils/studentSubjects
 * order), courses already started first, then that order. With no subject
 * list yet (still loading), the rail is returned unchanged.
 */
export function mySubjectsRail<R extends { course: any; summary: { completed: number } }>(
  rows: readonly R[], subjectCourseIds: readonly string[],
): R[] {
  if (!subjectCourseIds.length) return [...rows];
  const rank = new Map(subjectCourseIds.map((id, i) => [id, i] as const));
  return rows
    .filter((r) => rank.has(String(r.course?.id)))
    .sort((a, b) => Number(b.summary.completed > 0) - Number(a.summary.completed > 0)
      || (rank.get(String(a.course.id)) as number) - (rank.get(String(b.course.id)) as number));
}

/**
 * P4-R3: Accueil names its level exactly as Examens (StandingBlock), for a
 * guest and a signed-in student alike: "Mon niveau estimé", plus the muted
 * "hors français" only when the /20 actually leaves a subject out (estimate
 * mode with excluded subjects). Never "sans Français" (read like an error).
 */
export function homeLevelLabel(
  standing: { mode: string; excluded?: readonly string[] | null } | null | undefined,
  t: T,
  nameOf: (s: string) => string,
): { label: string; without: string | null } {
  const label = t('Mon niveau estimé', 'Nivo mwen estime');
  const ex = (standing?.excluded ?? []).filter(Boolean);
  if (standing?.mode !== 'estimate' || !ex.length) return { label, without: null };
  const ht = t('fr', 'ht') === 'ht';
  const names = ex.map((x) => (ht && x === 'Français' ? 'Fransè' : nameOf(x)).toLowerCase()).join(', ');
  return { label, without: t(`hors ${names}`, `san ${names}`) };
}

/** P4-R3: the level block shows only from Examens' source (useMonBac standing), with a number. */
export function homeLevelShown(standing: { mode: string; estimate20?: number | null; pct?: number | null } | null | undefined): boolean {
  if (!standing) return false;
  if (standing.mode === 'estimate') return typeof standing.estimate20 === 'number';
  if (standing.mode === 'readiness') return typeof standing.pct === 'number';
  return false;
}
