/**
 * A run where not one question got an answer (every grader status
 * "unanswered"). SessionResult then offers "Reprendre" instead of a blank
 * 0/10 with a sign-up ask.
 */
export function nothingAnswered(session: { statuses?: ReadonlyArray<string | null | undefined> } | null | undefined): boolean {
  const st = session?.statuses ?? [];
  return st.length > 0 && st.every((s) => !s || s === 'unanswered');
}
