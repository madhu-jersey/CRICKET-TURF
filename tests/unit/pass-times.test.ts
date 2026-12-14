import { describe, expect, it } from "vitest";
import { passTimes, type Slot, type SlotState } from "@/lib/booking/slots";
import { TE, translate } from "@/lib/i18n";

const day = (states: Record<string, SlotState>): Slot[] =>
  Object.entries(states).map(([time, state]) => ({ time, label: time, endLabel: "", startAt: "", endAt: "", price: 400, state }));

describe("monthly pass times", () => {
  it("is free only when one court has the hour open on every day", () => {
    const courtA = [day({ "18:00": "AVAILABLE", "19:00": "AVAILABLE" }), day({ "18:00": "BOOKED", "19:00": "AVAILABLE" })];
    expect(passTimes([courtA]).map((x) => [x.time, x.free])).toEqual([["18:00", false], ["19:00", true]]);
  });
  it("doesn't mix courts: free on A one day and on B the next is not a pass", () => {
    const a = [day({ "18:00": "AVAILABLE" }), day({ "18:00": "BOOKED" })];
    const b = [day({ "18:00": "BLOCKED" }), day({ "18:00": "AVAILABLE" })];
    expect(passTimes([a, b])[0].free).toBe(false);
    expect(passTimes([a, b, [day({ "18:00": "AVAILABLE" }), day({ "18:00": "AVAILABLE" })]])[0].free).toBe(true);
  });
  it("an hour missing on a closed day is not free; one already begun today says so", () => {
    expect(passTimes([[day({ "06:00": "AVAILABLE" }), day({})]])[0].free).toBe(false);
    expect(passTimes([[day({ "06:00": "PAST" }), day({ "06:00": "AVAILABLE" })]])[0]).toMatchObject({ free: false, started: true });
  });
});

describe("translations", () => {
  it("keep every {placeholder}, and unknown text falls back to English", () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [en, te] of Object.entries(TE)) expect(vars(te), en).toEqual(vars(en));
    expect(translate("te", "Not translated {n}", { n: 2 })).toBe("Not translated 2");
  });
});
