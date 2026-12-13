import { describe, expect, it } from "vitest";
import { balanceApplies } from "@/lib/booking/balance";

describe("balance at venue", () => {
  it.each(["PENDING_PAYMENT", "CONFIRMED", "COMPLETED"])("%s can owe a balance", (s) => expect(balanceApplies(s)).toBe(true));
  it.each(["CANCELLED", "REFUNDED", "EXPIRED", "NO_SHOW"])("%s owes nothing", (s) => expect(balanceApplies(s)).toBe(false));
});
