/**
 * Mon plan as a personal calendar (Ted, 2026-12-28: "create a calendar for
 * them: practise questions, do a real exam this day, and so on").
 *
 * From today to the exam (Bac / 9e: EXAM_START_DATES; Université: a rolling
 * 8 weeks), one item per day:
 *
 *   practice   Entraînement du jour (10 questions, ~15 min), its focus subject
 *              rotating through the weakest subjects
 *   mock       "Examen blanc · Mathématiques" on a Saturday, at most once per
 *              subject every 14 days, ready subjects first (MOCK_READY), else
 *              by schedule once a subject has gone 4 weeks without one
 *   bacBlanc   the full série paper on the last two Saturdays before the exam
 *   rest       one day a week (Sunday): Révision libre
 *
 * The last 3 weeks ramp up: a mock every 3rd day. The plan is always built
 * from TODAY, so missed days are not piled up: they simply drop out and the
 * rest shifts forward. Pure: same inputs, same calendar.
 */
import { localDateKey, DAILY_MINUTES } from './dailyPractice';

export type CalendarKind = 'practice' | 'mock' | 'bacBlanc' | 'rest';
export type CalendarItem = { date: string; kind: CalendarKind; subject?: string; minutes: number };

export const MOCK_SPACING_DAYS = 14;
export const RAMP_DAYS = 21;
export const ROLLING_DAYS = 56;
const MOCK_MINUTES = 120;
const BAC_BLANC_MINUTES = 180;

const DAY = 86_400_000;
const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

export function generateCalendar({ today, examDate, subjects, readySubjects = [], lastMock = {} }: {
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
  const focus = subjects.slice(0, Math.min(3, subjects.length));
  let practiceTurn = 0;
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
    items.push({ date, kind: 'practice', subject: focus[practiceTurn % focus.length], minutes: DAILY_MINUTES });
    practiceTurn += 1;
  }
  return items;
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
