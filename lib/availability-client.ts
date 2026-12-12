/**
 * Browser-side rules for slot grids (booking form, admin walk-in). A grid answer is drawn only if it
 * is for the court and IST date selected right now. [SEC-67]
 * - (a) Prefer what the server says it built the grid for (`courtId`/`date` in the response).
 * - (b) Fall back to what this request asked for, if the response doesn't say.
 * Both must equal the current selection, so an old answer that arrives late (a slow first load, a
 * 30-second refresh, a pre-submit check) can never replace the grid for a newer selection.
 */
export type GridSelection = { courtId: string; date: string };
export type GridAnswer<S> = { courtId?: string; date?: string; slots: S[] };

export const sameSelection = (a: GridSelection | null, b: GridSelection | null) => !!a && !!b && a.courtId === b.courtId && a.date === b.date;

export function answerMatches(answer: { courtId?: string; date?: string }, sent: GridSelection, current: GridSelection | null): boolean {
  if (!current || !sameSelection(sent, current)) return false;
  const answeredFor = { courtId: answer.courtId ?? sent.courtId, date: answer.date ?? sent.date };
  return sameSelection(answeredFor, current);
}
