import type { PaymentOrder } from "@prisma/client";

/** Historical records remain readable; V5 has no checkout or provider recovery. */
export function publicOrder(order: PaymentOrder) {
  return {
    id: order.id, status: order.status, amountFen: order.amountFen,
    membershipEndsAt: order.membershipEndsAt,
  };
}
