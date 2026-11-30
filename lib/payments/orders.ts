import type { PaymentOrder } from "@prisma/client";
import { safeCheckoutUrl } from "./stripe";

/** Historical records remain readable; V5 has no checkout or provider recovery. */
export function publicOrder(order: PaymentOrder) {
  return {
    id: order.id, status: order.status, amountFen: order.amountFen,
    membershipEndsAt: order.membershipEndsAt,
    refundedAmountFen:order.refundedAmountFen??0,disputeStatus:order.disputeStatus??"none",
    checkoutUrl:order.status==="pending"?safeCheckoutUrl(order.checkoutUrl):null,
    stripe:order.provider==="stripe",testPayment:order.testPayment,
  };
}
