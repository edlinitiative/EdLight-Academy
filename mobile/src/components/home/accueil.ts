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
 * guest and a signed-in student alike: "Niveau" (owner 2026-12-29), plus
 * "hors français" only when the /20 actually leaves a subject out (estimate
 * mode with excluded subjects). Never "sans Français" (read like an error).
 */
export function homeLevelLabel(
  standing: { mode: string; excluded?: readonly string[] | null } | null | undefined,
  t: T,
  nameOf: (s: string) => string,
): { label: string; without: string | null } {
  // Owner (2026-12-29): just "Niveau" + the number; "hors …" is spoken only.
  const label = t('Niveau', 'Nivo');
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

/**
 * ONE today (P4-R4 lead decision): what Accueil's "Pour aujourd'hui" row,
 * Accueil's bar button and Examens' Cette semaine today line all NAME, from
 * the one resolver (hooks/useToday, itself reading useStudyCalendar's
 * todayItem) — and they all open it with `useToday().start` (which goes
 * through cal.targetFor for a plan day). Titled the way Mon plan titles its
 * day row (planDayTitle); `verb` is the bar button's words, the task's own
 * verb ("Passer l'examen blanc"), never another task's name.
 *
 *   diagnostic          Mesurer mon niveau      / verb "Mesurer mon niveau"
 *   diagnostic-resume   Mesurer mon niveau      / verb "Reprendre le test"
 *   weak-set            the chapter             / verb "S'entraîner"
 *   practice            the subject (planDayTitle), else "Entraînement du jour"
 *                                               / verb "S'entraîner"
 *   mock                Examen blanc            / verb "Passer l'examen blanc"
 *   bacBlanc            Bac blanc (9e: Examen blanc du 9e)
 *                                               / verb "Passer le Bac blanc" (fits the bar beside "Mon plan")
 *   done                the day's title, meta "Fait / 8/10" / verb "Mon plan"
 */
export type TodayTaskKind = 'diagnostic' | 'diagnostic-resume' | 'weak-set' | 'practice' | 'mock' | 'bacBlanc' | 'done';
export type TodayTask = {
  kind: TodayTaskKind;
  title: string;
  /** "Entraînement du jour / 10 questions / 15 min", "Mathématiques / 2 h", "Q 7/20 / 18 min". */
  meta: string | null;
  /** The bar button's words. */
  verb: string;
  done: boolean;
  /** The facts as numbers from the shared today (utils/today), for icon +
   *  number displays (Accueil cards); null when absent. Never parsed from meta. */
  questions: number | null;
  minutes: number | null;
  /** The real subject key the task works on, else null. */
  subject: string | null;
  /** "Passer l'examen blanc : Mathématiques" for VoiceOver. */
  accessibilityLabel: string;
};

export function todayTaskOf(input: {
  today: {
    kind: string; title: string; meta: string | null; variant?: 'practice' | 'mock' | 'bacBlanc';
    questions?: number | null; minutes?: number | null; subject?: string | null;
  } | null | undefined;
  item: Pick<CalendarItem, 'kind' | 'subject' | 'minutes'> | null | undefined;
  t: T;
  nameOf: (s: string) => string;
  is9e?: boolean;
}): TodayTask | null {
  const { today, item, t, nameOf, is9e } = input;
  if (!today) return null;
  const SEP_ = ' / ';
  const train = t('S’entraîner', 'Antrene m');
  const daily = t('Entraînement du jour', 'Antrènman jodi a');
  const make = (kind: TodayTaskKind, title: string, meta: string | null, verb: string, done = false): TodayTask => ({
    kind, title, meta: meta || null, verb, done,
    // Numbers come from the shared today, never parsed back out of the text.
    questions: done ? null : (today.questions ?? null),
    minutes: done ? null : (kind === 'mock' || kind === 'bacBlanc' ? (item?.minutes || today.minutes || null) : (today.minutes ?? null)),
    subject: kind === 'bacBlanc' || kind === 'diagnostic' || kind === 'diagnostic-resume' ? null : (today.subject ?? item?.subject ?? null),
    accessibilityLabel: [verb === title ? verb : `${verb} : ${title}`, meta].filter(Boolean).join(', '),
  });
  switch (today.kind) {
    case 'diagnostic': return make('diagnostic', today.title, today.meta, t('Mesurer mon niveau', 'Mezire nivo mwen'));
    case 'diagnostic-resume': return make('diagnostic-resume', today.title, today.meta, t('Reprendre le test', 'Kontinye tès la'));
    case 'weak-set': return make('weak-set', today.title, today.meta, train);
    case 'done': {
      const title = item ? planDayTitle(item, t, nameOf, is9e) : today.title;
      return make('done', title === t('Repos', 'Repo') ? daily : title, today.meta, t('Mon plan', 'Plan mwen'), true);
    }
    default: break;
  }
  if (today.variant === 'mock') {
    const meta = [item?.subject ? nameOf(item.subject) : null, item?.minutes ? durationLabel(item.minutes) : today.meta].filter(Boolean).join(SEP_);
    return make('mock', t('Examen blanc', 'Egzamen blan'), meta, t('Passer l’examen blanc', 'Fè egzamen blan an'));
  }
  if (today.variant === 'bacBlanc') {
    const title = is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan');
    const meta = [t('Toutes les matières', 'Tout matyè yo'), item?.minutes ? durationLabel(item.minutes) : null].filter(Boolean).join(SEP_);
    return make('bacBlanc', title, meta, is9e ? t('Passer l’examen blanc', 'Fè egzamen blan an') : t('Passer le Bac blanc', 'Fè Bak blan an'));
  }
  const subject = item?.kind === 'practice' && item.subject ? item.subject : null;
  const title = subject ? planDayTitle({ kind: 'practice', subject }, t, nameOf, is9e) : daily;
  // Short meta (fits 13pt beside 44pt art + chevron): the size only; the
  // title already names the task.
  return make('practice', title, today.meta, train);
}
