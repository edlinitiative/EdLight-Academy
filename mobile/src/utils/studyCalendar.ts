/**
 * Mon plan as a personal calendar (Ted, 2026-12-28: "create a calendar for
 * them: practise questions, do a real exam this day, and so on").
 *
 * From today to the exam (Bac / 9e: EXAM_START_DATES; Université: a rolling
 * 8 weeks), one item per day:
 *
 *   practice   Entraînement du jour (10 questions, ~15 min) built around
 *              one subject. The rotation is fixed per WEEK (practiceSubjectOn):
 *              Mon–Sat = 1st, 2nd, 3rd, 1st, 2nd subject, then one more that
 *              changes each week, so the agenda doesn't reshuffle daily and
 *              the weakest subjects come back most often
 *   mock       "Examen blanc · Mathématiques" on a Saturday, at most once per
 *              subject every 14 days, ready subjects first (MOCK_READY), else
 *              by schedule once a subject has gone 4 weeks without one
 *   bacBlanc   the suggested opening day of a Bac blanc (one paper per
 *              subject in 7 days, utils/bacBlanc) on the last two Saturdays
 *              before the exam; done once a session starts on or after it
 *   rest       one day a week (Sunday): Révision libre
 *
 * The last 3 weeks ramp up: a mock every 3rd day. The plan is always built
 * from TODAY, so missed days are not piled up: they simply drop out and the
 * rest shifts forward. Pure: same inputs, same calendar.
 */
import { localDateKey, DAILY_MINUTES, DAILY_COUNT } from './dailyPractice';

export type CalendarKind = 'practice' | 'mock' | 'bacBlanc' | 'rest';
/** `questions`: practice days only, the day's set length (Profil "Temps par jour"). */
export type CalendarItem = { date: string; kind: CalendarKind; subject?: string; minutes: number; questions?: number };

export const MOCK_SPACING_DAYS = 14;
export const RAMP_DAYS = 21;
export const ROLLING_DAYS = 56;
const MOCK_MINUTES = 120;
const BAC_BLANC_MINUTES = 180;

const DAY = 86_400_000;
const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

export function generateCalendar({ today, examDate, subjects, readySubjects = [], lastMock = {}, dailyQuestions = DAILY_COUNT, dailyMinutes = DAILY_MINUTES }: {
  /** Local date "2026-12-28" the plan starts from. */
  today: string;
  /** First exam day (exclusive end); null = rolling 8 weeks. */
  examDate: string | null;
  /** Subjects to rotate, weakest / most important first. */
  subjects: string[];
  /** Subjects past the "prêt pour un examen blanc" threshold. */
  readySubjects?: string[];
  /** Last real mock per subject (date), so spacing survives a re-plan. */
  lastMock?: Record<string, string>;
  /** The daily set's length and minutes (dailyCountForMinutes / dailyMinutesFor). */
  dailyQuestions?: number;
  dailyMinutes?: number;
}): CalendarItem[] {
  const start = parse(today);
  const end = examDate ? parse(examDate) : new Date(start.getTime() + ROLLING_DAYS * DAY);
  const total = Math.round((end.getTime() - start.getTime()) / DAY);
  if (total <= 0 || subjects.length === 0) return [];

  const ready = new Set(readySubjects);
  const last: Record<string, number> = {};
  for (const [s, d] of Object.entries(lastMock)) last[s] = Math.round((parse(d).getTime() - start.getTime()) / DAY);
  // Saturdays left before the exam, to place the two "Bac blanc".
  const saturdays: number[] = [];
  for (let i = 0; i < total; i++) if (new Date(start.getTime() + i * DAY).getDay() === 6) saturdays.push(i);
  const bacBlancDays = new Set(examDate ? saturdays.slice(-2) : []);

  const items: CalendarItem[] = [];
  let mockTurn = 0;
  let sinceRampMock = 99;

  for (let i = 0; i < total; i++) {
    const d = new Date(start.getTime() + i * DAY);
    const date = localDateKey(d);
    const dow = d.getDay();
    const daysLeft = total - i;
    if (bacBlancDays.has(i)) { items.push({ date, kind: 'bacBlanc', minutes: BAC_BLANC_MINUTES }); continue; }
    if (dow === 0) { items.push({ date, kind: 'rest', minutes: 0 }); continue; }

    // Mock subject: ready subjects (≥ 14 days since their last mock) first,
    // then, by schedule, a subject with 28 days without one (counted from the
    // plan's start when it never had one: practice comes first).
    const mockSubject = (rampMode: boolean): string | null => {
      const order = [...subjects.filter((x) => ready.has(x)), ...subjects.filter((x) => !ready.has(x))];
      for (let k = 0; k < order.length; k++) {
        const s = order[(mockTurn + k) % order.length];
        const since = i - (last[s] ?? 0);
        // Final weeks: any subject a week after its last mock.
        if (rampMode ? (last[s] == null || since >= 7) : ready.has(s) ? (last[s] == null || since >= MOCK_SPACING_DAYS) : since >= 28) return s;
      }
      return null;
    };

    const inRamp = !!examDate && daysLeft <= RAMP_DAYS;
    sinceRampMock += 1;
    if ((inRamp && sinceRampMock >= 3) || (!inRamp && dow === 6)) {
      const s = mockSubject(inRamp);
      if (s) {
        items.push({ date, kind: 'mock', subject: s, minutes: MOCK_MINUTES });
        last[s] = i; mockTurn += 1; sinceRampMock = 0;
        continue;
      }
    }
    items.push({ date, kind: 'practice', subject: practiceSubjectOn(date, subjects), minutes: dailyMinutes, questions: dailyQuestions });
  }
  return items;
}

// ── Bac blanc days (Mon Bac phase 2) ─────────────────────────────────────────

/** A Bac blanc is sat inside this many days from its start (utils/bacBlanc). */
export const BAC_BLANC_WINDOW_DAYS = 7;

/**
 * A `bacBlanc` item's meta: "11 épreuves / 7 jours", the count from the
 * caller's composition (utils/bacBlanc composeBacBlanc; no catalogue here).
 * Null without a count (no filière / catalogue not read yet).
 */
export function bacBlancMeta(count: number | null | undefined, t: (fr: string, ht: string) => string = (fr) => fr, sep = ' / '): string | null {
  if (!(typeof count === 'number' && count > 0)) return null;
  const ep = count === 1 ? t('épreuve', 'eprèv') : t('épreuves', 'eprèv');
  return `${count} ${ep}${sep}${BAC_BLANC_WINDOW_DAYS} ${t('jours', 'jou')}`;
}

/**
 * A Bac blanc day is done (no "Marquer fait") once a Bac blanc session was
 * started on or after it. `sessionStarts`: the sessions' start times (ms).
 */
export function bacBlancDayDone(date: string, sessionStarts: number[]): boolean {
  return sessionStarts.some((ms) => Number.isFinite(ms) && localDateKey(new Date(ms)) >= date);
}

/** A fixed Monday the week numbers count from. */
const WEEK_ZERO = '2024-01-01';

/** Monday of the week holding `iso`. */
export function mondayOf(iso: string): string {
  return addDays(iso, -((parse(iso).getDay() + 6) % 7));
}

/** Weeks since WEEK_ZERO (a stable, date-only week number). */
export function weekIndexOf(iso: string): number {
  return Math.floor(daysBetween(WEEK_ZERO, mondayOf(iso)) / 7);
}

/**
 * The practice subject of a date, from the week's ordered subjects (weakest
 * × coefficient first). Depends only on the date and the list, so the same
 * week always reads the same: Mon 1st, Tue 2nd, Wed 3rd, Thu 1st, Fri 2nd,
 * Sat a 4th+ subject that changes from week to week.
 */
export function practiceSubjectOn(iso: string, subjects: string[]): string | undefined {
  const n = subjects.length;
  if (!n) return undefined;
  const day = (parse(iso).getDay() + 6) % 7; // Mon 0 … Sun 6
  const base = [0, 1, 2, 0, 1][day];
  if (base != null) return subjects[base % Math.min(n, 3)];
  if (n <= 3) return subjects[2 % n];
  return subjects[3 + (weekIndexOf(iso) % (n - 3))];
}

// ── Subject order: weakness × coefficient ────────────────────────────────────

/** No data yet: science séries start with these. */
export const SCIENCE_DEFAULT_ORDER = ['Mathématiques', 'Physique', 'Chimie', 'SVT'];
/** No data and no série: a general order (never the bank's order). */
export const GENERAL_DEFAULT_ORDER = [
  'Mathématiques', 'Français', 'Physique', 'Chimie', 'SVT', 'Histoire-Géo', 'Philosophie', 'Économie', 'Anglais', 'Espagnol', 'Kreyòl',
];
const SCIENCE_TRACKS = new Set(['SVT', 'SMP']);
/** Readiness assumed for a subject with no data (so it ranks among the middling ones). */
export const UNKNOWN_PCT = 50;

/**
 * Subjects ordered by what they are worth practising: (1 − readiness) ×
 * série coefficient, readiness from the skill model / papers (`pct`, 0–100),
 * UNKNOWN_PCT when a subject has no data. Ties (and the no-data case) follow
 * the série coefficient, then a sensible default order (Maths, Physique,
 * Chimie, SVT first for science séries), never the bank's order. Only
 * subjects in `available` (the ones with questions).
 */
export function rankStudySubjects({ available, coefficients = {}, pct = {}, track }: {
  available: string[];
  coefficients?: Record<string, number>;
  pct?: Record<string, number | null | undefined>;
  track?: string | null;
}): string[] {
  const defaults = track && SCIENCE_TRACKS.has(track) ? [...SCIENCE_DEFAULT_ORDER, ...GENERAL_DEFAULT_ORDER] : GENERAL_DEFAULT_ORDER;
  const rankOf = (s: string) => { const i = defaults.indexOf(s); return i < 0 ? defaults.length : i; };
  const list = Array.from(new Set(available.filter(Boolean)));
  const score = (s: string) => {
    const p = pct[s];
    const r = typeof p === 'number' && Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : UNKNOWN_PCT;
    return (1 - r / 100) * (coefficients[s] ?? 1);
  };
  return list
    .map((s, i) => ({ s, i, score: score(s), c: coefficients[s] ?? 1, d: rankOf(s) }))
    .sort((a, b) => b.score - a.score || b.c - a.c || a.d - b.d || a.i - b.i)
    .map((x) => x.s);
}

// ── The plan's anchor: which exam, which date ────────────────────────────────

export type PlanExamKind = 'bac' | '9e' | 'school' | null;
export type PlanAnchor = { kind: PlanExamKind; date: string | null; school?: string | null };

/**
 * One plan, anchored to the student's exam: Bac 2027-06-28 for NS4, 9e AF
 * 2027-06-14 for 9e (examReadiness EXAM_START_DATES), the Université visée's
 * concours date for pré-fac (data/schoolExamDates) when it is known, else a
 * rolling 8 weeks (date null). A date already past also falls back to rolling.
 */
export function planAnchor({ exam, level, targetSchool, today, examDates, schoolDate }: {
  exam: 'bac' | '9e' | null;
  level: string;
  targetSchool?: string | null;
  today: string;
  examDates: Record<'bac' | '9e', string>;
  schoolDate: (key: string | null | undefined, today: string) => string | null;
}): PlanAnchor {
  if (exam) {
    const d = examDates[exam];
    return { kind: exam, date: d && d > today ? d : null };
  }
  if (level === 'university') {
    const d = schoolDate(targetSchool, today);
    return d ? { kind: 'school', date: d, school: targetSchool ?? null } : { kind: null, date: null, school: targetSchool ?? null };
  }
  return { kind: null, date: null };
}

/** Whole days from `a` to `b` (ISO local dates). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / DAY);
}

/** "Semaine N" of a plan started on `start` (week 1 = its first 7 days); null without a start. */
export function planWeekNumber(start: string | null | undefined, today: string): number | null {
  if (!start) return null;
  const d = daysBetween(start, today);
  return d < 0 ? 1 : Math.floor(d / 7) + 1;
}

/** "2026-12-28" + n days. */
export function addDays(iso: string, n: number): string {
  const d = parse(iso);
  d.setDate(d.getDate() + n);
  return localDateKey(d);
}

/** J-100 / J-30 / J-7 milestone dates still ahead of `today` (strictly after). */
export const MILESTONE_DAYS = [100, 30, 7] as const;
export function milestones(examDate: string | null, today: string): { days: number; date: string }[] {
  if (!examDate) return [];
  return MILESTONE_DAYS.map((days) => ({ days, date: addDays(examDate, -days) })).filter((m) => m.date > today);
}

// ── Week strip and month grid (Mon plan) ─────────────────────────────────────

export type DayState = 'done' | 'missed' | 'rest' | 'today' | 'todayDone' | 'planned';
export type WeekDay = { date: string; state: DayState; item: CalendarItem | null };

/**
 * Monday → Sunday of the week holding `today`. Past days come from the done
 * marks (the calendar itself starts today): done, rest (Sunday) or missed.
 */
export function weekStrip(items: CalendarItem[], today: string, isDone: (date: string) => boolean): WeekDay[] {
  const byDate = new Map(items.map((c) => [c.date, c]));
  const dow = (parse(today).getDay() + 6) % 7; // Mon = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const item = byDate.get(date) ?? null;
    const done = isDone(date);
    let state: DayState;
    if (date < today) state = done ? 'done' : parse(date).getDay() === 0 ? 'rest' : 'missed';
    else if (date === today) state = done ? 'todayDone' : item?.kind === 'rest' ? 'rest' : 'today';
    else state = item?.kind === 'rest' ? 'rest' : 'planned';
    return { date, state, item };
  });
}

/** Done / planned study days of the week (rest days left out): "3/6". */
export function weekProgress(week: WeekDay[]): { done: number; total: number } {
  const study = week.filter((d) => d.state !== 'rest');
  return { done: study.filter((d) => d.state === 'done' || d.state === 'todayDone').length, total: study.length };
}

/** A month as weeks of 7 cells, Monday first; cells outside the month are null. */
export function monthGrid(year: number, month0: number): (string | null)[][] {
  const first = new Date(year, month0, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(year, month0 + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysIn }, (_, i) => localDateKey(new Date(year, month0, i + 1))),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
