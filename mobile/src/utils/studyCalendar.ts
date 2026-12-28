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
