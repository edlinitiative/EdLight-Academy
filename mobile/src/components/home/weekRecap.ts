/**
 * Home's Monday recap (R8): on the first open of a week, the plan line reads
 * last week's result ("Semaine 3 / 5/6 / Électricité") for that day, then
 * reverts to this week's line. Pure: state in, display facts out.
 */
import type { SkillMap } from '../../utils/skills';
import { addDays, mondayOf, planWeekNumber } from '../../utils/studyCalendar';
import type { WeekRecap } from './HomeSections';

/** What Home keeps on the phone: the week (Monday key) and the day the recap was first shown. */
export type RecapSeen = { week: string; day: string };

/**
 * Show the recap today? The first open of a week records the day; the recap
 * shows for the rest of that day only. `next` is what to store (null = keep).
 */
export function recapVisible(seen: RecapSeen | null, today: string): { show: boolean; next: RecapSeen | null } {
  const week = mondayOf(today);
  if (!seen || seen.week !== week) return { show: true, next: { week, day: today } };
  return { show: seen.day === today, next: null };
}

const startOfDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

/**
 * Last week's plan result: study days (Monday–Saturday, from the plan's
 * start) done over planned, and the skills first mastered that week. Null
 * when the plan did not exist last week or nothing was planned.
 */
export function lastWeekRecap(opts: {
  today: string;
  done: Record<string, true | undefined>;
  planStart: string | null;
  skills: SkillMap | null | undefined;
  title: (skillId: string) => string;
}): WeekRecap | null {
  const { today, done, planStart, skills, title } = opts;
  const thisMonday = mondayOf(today);
  if (!planStart || planStart >= thisMonday) return null;
  const lastMonday = addDays(thisMonday, -7);
  let total = 0;
  let count = 0;
  for (let i = 0; i < 6; i++) {
    const date = addDays(lastMonday, i);
    if (date < planStart) continue;
    total += 1;
    if (done[date]) count += 1;
  }
  if (total === 0) return null;
  const from = startOfDay(lastMonday);
  const to = startOfDay(thisMonday);
  const mastered = Object.entries(skills ?? {})
    .filter(([, r]) => r?.masteredAt != null && r.masteredAt >= from && r.masteredAt < to)
    .sort(([, a], [, b]) => (a!.masteredAt! - b!.masteredAt!))
    .map(([id]) => title(id))
    .filter(Boolean);
  return { week: planWeekNumber(planStart, addDays(thisMonday, -1)), done: count, total, mastered };
}
