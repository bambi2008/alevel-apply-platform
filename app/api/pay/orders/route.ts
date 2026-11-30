import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { checkoutEnabled, PURCHASE_TERMS_VERSION } from "@/lib/payments/config";
import { createStripeCheckout } from "@/lib/payments/checkout";
import { consumePersistentRateLimit, rateLimitKey } from "@/lib/security/rate-limit";
import { boundedJson, privateNoStore, sameOriginWrite } from "@/lib/security/json-request";

const agreement = z.object({ agreed: z.literal(true), termsVersion: z.literal(PURCHASE_TERMS_VERSION) }).strict();
const checkoutAgreement=z.object({agreed:z.literal(true),termsVersion:z.literal(PURCHASE_TERMS_VERSION),paymentDataConsent:z.literal(true),requestId:z.uuid(),locale:z.enum(["zh-CN","en"])}).strict();

/** Client supplies consent and an idempotency token, never price or account ID. */
export async function POST(request: NextRequest) {
  const originError = sameOriginWrite(request);
  if (originError) return originError;
  const user = (await auth())?.user;
  const respond = (value: unknown, status: number) => NextResponse.json(value, { status, headers: privateNoStore });
  if (!user) return respond({ error: "unauthenticated" }, 401);
  const body = await boundedJson(request, 1024);
  if (!body.ok) return body.response;
  if (!checkoutEnabled()) {
    if(!agreement.safeParse(body.value).success&&!checkoutAgreement.safeParse(body.value).success)return respond({error:"agreement_required"},400);
    return respond({error:"payments_disabled",checkoutEnabled:false},503);
  }
  const parsed=checkoutAgreement.safeParse(body.value);
  if(!parsed.success)return respond({error:"agreement_required"},400);
  const limit=await consumePersistentRateLimit(rateLimitKey("stripe-checkout",user.id),{limit:20,windowMs:60*60_000});
  if(!limit.allowed)return respond({error:"rate_limited"},429);
  try {
    const result=await createStripeCheckout({userId:user.id,...parsed.data});
    return respond(result,200);
  } catch {
    console.error("[stripe] checkout creation failed");
    return respond({error:"checkout_unavailable"},503);
  }
}
