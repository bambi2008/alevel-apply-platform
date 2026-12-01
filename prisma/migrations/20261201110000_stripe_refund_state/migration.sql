ALTER TABLE "PaymentOrder" ADD COLUMN "refundLedgerReady" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "StripeRefundState" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amountFen" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StripeRefundState_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StripeRefundState_amount_check" CHECK ("amountFen" > 0),
  CONSTRAINT "StripeRefundState_status_check" CHECK ("status" IN ('pending', 'requires_action', 'succeeded', 'failed', 'canceled')),
  CONSTRAINT "StripeRefundState_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PaymentOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "StripeRefundState_orderId_idx" ON "StripeRefundState"("orderId");
