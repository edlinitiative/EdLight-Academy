/** Défi du jour time helpers (pure; ArenaPlaySections re-exports them). */

/** "6 h 12" until local midnight (the daily round resets on the local date, streakService.todayStr). */
export function untilMidnight(now: Date): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

/** The Défi's time wording (R4): "encore 21 min" (time left today), "nouveau dans 3 h 04" once done. Never a bare duration. */
export function dailyLeftLabel(done: boolean, left: string, t: (fr: string, ht: string) => string): string {
  return done ? t(`nouveau dans ${left}`, `nouvo nan ${left}`) : t(`encore ${left}`, `rete ${left}`);
}
