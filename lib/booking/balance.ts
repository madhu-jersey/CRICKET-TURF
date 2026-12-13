import type { BookingStatus } from "@/db/schema";

/** Statuses where a balance can still be owed at the venue. A cancelled, expired or no-show booking owes nothing. */
const OWED: string[] = ["PENDING_PAYMENT", "CONFIRMED", "COMPLETED"] satisfies BookingStatus[];

export const balanceApplies = (status: string) => OWED.includes(status);
