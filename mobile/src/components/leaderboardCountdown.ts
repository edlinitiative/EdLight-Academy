/**
 * The weekly board's reset countdown (round 8): "fin dans 2 j 5 h",
 * "fin dans 3 h", "fin dans 37 min" under an hour — never "fin dans 0 h".
 * Same reset as leaderboardService.timeToWeekEnd: next Monday 00:00 local.
 * Pure (no Firebase) so it can be unit-tested.
 */
export function weekEndCountdown(t: (fr: string, ht: string) => string, now = new Date()): string {
  const daysUntilMonday = (8 - now.getDay()) % 7 || 7; // Sun=0 … Sat=6 → 1..7
  const nextMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMonday);
  const ms = Math.max(0, nextMonday.getTime() - now.getTime());
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return t(`fin dans ${days} j ${hours} h`, `fini nan ${days} j ${hours} è`);
  if (hours > 0) return t(`fin dans ${hours} h`, `fini nan ${hours} è`);
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return t(`fin dans ${minutes} min`, `fini nan ${minutes} min`);
}

/** Rank column width, Home's compact board and the full Classement alike (r8). */
export const RANK_COL = 24;
