import { describe, expect, it } from "vitest";
import { balanceApplies, balanceCells } from "@/lib/booking/balance";

describe("balance at venue", () => {
  it.each(["PENDING_PAYMENT", "CONFIRMED", "COMPLETED"])("%s can owe a balance", (s) => expect(balanceApplies(s)).toBe(true));
  it.each(["CANCELLED", "REFUNDED", "EXPIRED", "NO_SHOW"])("%s owes nothing", (s) => expect(balanceApplies(s)).toBe(false));
});

describe("balance in the spreadsheet export", () => {
  const row = (status: string, balancePaidAt: Date | null = null) => balanceCells({ status, balance: 600, balancePaidAt });

  it("shows what is still owed", () => expect(row("CONFIRMED")).toEqual([600, "no"]));
  it.each(["CANCELLED", "REFUNDED", "EXPIRED", "NO_SHOW"])("%s leaves both cells empty", (s) => expect(row(s)).toEqual(["", ""]));
  it("keeps a balance that was collected, whatever happened later", () => {
    expect(row("COMPLETED", new Date())).toEqual([600, "yes"]);
    expect(row("NO_SHOW", new Date())).toEqual([600, "yes"]);
  });
});
