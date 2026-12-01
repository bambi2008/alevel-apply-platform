import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));

import { PaymentStatus } from "@/components/payment-status";

const paid = {
  id: "synthetic-order", status: "paid" as const, amountFen: 39900,
  membershipEndsAt: "2027-03-08T07:36:02.239Z", refundedAmountFen: 0,
  stripe: true, testPayment: true,
};

describe.each([false, true])("payment status in English=%s", en => {
  it("shows a full refund without presenting the revoked order expiry as access", () => {
    const html = renderToStaticMarkup(createElement(PaymentStatus, { en, initial: { ...paid, refundedAmountFen: 39900 } }));
    expect(html).toContain(en ? ">Refunded</p>" : ">已退款</p>");
    expect(html).toContain(en ? "Other valid access remains." : "其他有效权益保留。");
    expect(html).not.toContain("2027-03-08");
  });

  it("distinguishes a partial refund and retains the paid access date", () => {
    const html = renderToStaticMarkup(createElement(PaymentStatus, { en, initial: { ...paid, refundedAmountFen: 10000 } }));
    expect(html).toContain(en ? "Paid · partially refunded" : "已支付 · 部分退款");
    expect(html).toContain("2027-03-08");
    expect(html).not.toContain(en ? "Access from this order has ended." : "此订单的付费权益已撤销");
  });

  it("preserves the paid label and recorded expiry before any refund", () => {
    const html = renderToStaticMarkup(createElement(PaymentStatus, { en, initial: paid }));
    expect(html).toContain(en ? ">Paid</p>" : ">已支付</p>");
    expect(html).toContain("2027-03-08");
  });
});
