/**
 * Pure reads of the stored streak (users/{uid}/streaks/global, services/streakService).
 */
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function daysSince(dateKey: string, now: Date): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000);
}

/**
 * The run that is still alive today, by the rules recordActivity applies: the
 * last study day is today or yesterday, or one day was missed and a freeze can
 * cover it. Otherwise 0 (the next activity would restart at 1).
 */
export function liveStreak(
  s: { currentStreak?: number; lastActivityDate?: string | null; streakFreezes?: number },
  now: Date = new Date(),
): number {
  const count = s.currentStreak ?? 0;
  if (!s.lastActivityDate) return count;
  const gap = daysSince(s.lastActivityDate, now);
  return gap <= 1 || (gap === 2 && (s.streakFreezes ?? 0) > 0) ? count : 0;
}

export type StreakDay = { key: string; state: 'done' | 'frozen' | 'open'; today: boolean };

/** Monday to Sunday of the current week. */
export function streakWeek(activeDays: string[] = [], frozenDays: string[] = [], now: Date = new Date()): StreakDay[] {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const today = key(now);
  return Array.from({ length: 7 }, (_, i) => {
    const k = key(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
    return { key: k, today: k === today, state: activeDays.includes(k) ? 'done' : frozenDays.includes(k) ? 'frozen' : 'open' };
  });
}
