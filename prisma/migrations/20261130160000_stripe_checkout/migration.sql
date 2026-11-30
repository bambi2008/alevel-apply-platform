ALTER TABLE "PaymentOrder" DROP CONSTRAINT "PaymentOrder_payway_check";
ALTER TABLE "PaymentOrder" ADD CONSTRAINT "PaymentOrder_payway_check" CHECK ("payway" IN ('wechat','alipay','stripe'));
ALTER TABLE "PaymentOrder"
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'cny' CHECK ("currency" = 'cny'),
  ADD COLUMN "checkoutSessionId" TEXT,
  ADD COLUMN "stripeAccountId" TEXT,
  ADD COLUMN "checkoutUrl" TEXT,
  ADD COLUMN "refundedAmountFen" INTEGER NOT NULL DEFAULT 0 CHECK ("refundedAmountFen" >= 0 AND "refundedAmountFen" <= "amountFen"),
  ADD COLUMN "disputeStatus" TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN "disputeVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reviewRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "paymentDataConsentAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "PaymentOrder_checkoutSessionId_key" ON "PaymentOrder"("checkoutSessionId");
CREATE TABLE "MembershipGrant" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "orderId" TEXT UNIQUE REFERENCES "PaymentOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "plan" "MembershipPlan" NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("endsAt" > "startsAt")
);
CREATE INDEX "MembershipGrant_userId_startsAt_endsAt_idx" ON "MembershipGrant"("userId","startsAt","endsAt");
CREATE TABLE "StripeEventReceipt" (
  "id" TEXT PRIMARY KEY,
  "type" TEXT NOT NULL,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
