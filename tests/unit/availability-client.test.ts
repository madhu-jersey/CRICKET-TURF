/** SEC-67: a slot-grid answer is drawn only for the court + date selected right now. */
import { describe, expect, it } from "vitest";
import { answerMatches, sameSelection } from "@/lib/availability-client";

const A = { courtId: "court-1", date: "2026-11-21" };
const B = { courtId: "court-1", date: "2026-11-24" };
const C = { courtId: "court-2", date: "2026-11-21" };

describe("SEC-67 answerMatches", () => {
  it("accepts an answer for the current selection, using what the server says it built (a)", () => {
    expect(answerMatches({ ...A }, A, A)).toBe(true);
  });
  it("drops a late answer for an earlier date or court", () => {
    expect(answerMatches({ ...A }, A, B)).toBe(false); // date changed while A was loading
    expect(answerMatches({ ...A }, A, C)).toBe(false); // court changed while A was loading
  });
  it("drops an answer the server built for something other than what this request asked", () => {
    expect(answerMatches({ ...B }, A, A)).toBe(false);
  });
  it("falls back to what the request asked for when the answer doesn't say (b)", () => {
    expect(answerMatches({}, A, A)).toBe(true);
    expect(answerMatches({}, A, B)).toBe(false);
  });
  it("never matches without a selection", () => {
    expect(answerMatches({ ...A }, A, null)).toBe(false);
    expect(sameSelection(null, A)).toBe(false);
  });
});
