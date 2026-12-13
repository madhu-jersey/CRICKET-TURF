import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RefundStatus } from "@/components/booking/refund-status";

const html = (refunded: number, pending: number) => renderToStaticMarkup(createElement(RefundStatus, { refunded, pending }));

describe("SEC-69 refund status on the booking page", () => {
  it("shows a refund that was sent", () => {
    expect(html(300, 0)).toContain("Refund of ₹300 sent");
    expect(html(300, 0)).not.toContain("refund-pending");
  });

  it("tells the customer when the refund failed and is being retried", () => {
    expect(html(0, 300)).toContain("Your refund of ₹300 hasn&#x27;t gone through yet");
    expect(html(0, 300)).not.toContain("refund-sent");
  });

  it("shows both parts of a partly sent refund, and nothing without one", () => {
    expect(html(200, 100)).toMatch(/₹200 sent.*₹100 hasn/);
    expect(html(0, 0)).toBe("");
  });
});
