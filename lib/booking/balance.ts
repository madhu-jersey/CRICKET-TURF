import type { BookingStatus } from "@/db/schema";

/** Statuses where a balance can still be owed at the venue. A cancelled, expired or no-show booking owes nothing. */
const OWED: string[] = ["PENDING_PAYMENT", "CONFIRMED", "COMPLETED"] satisfies BookingStatus[];

export const balanceApplies = (status: string) => OWED.includes(status);

/**
 * "Balance" and "Balance paid" for the spreadsheet export. Both are empty when nothing is owed, so adding
 * up the column gives the right total. A balance that was already collected always stays.
 */
export function balanceCells(b: { status: string; balance: number; balancePaidAt: Date | null }): [number | "", "yes" | "no" | ""] {
  if (b.balancePaidAt) return [b.balance, "yes"];
  return balanceApplies(b.status) ? [b.balance, "no"] : ["", ""];
}
