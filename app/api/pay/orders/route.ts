import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { CHECKOUT_ENABLED, PURCHASE_TERMS_VERSION } from "@/lib/payments/config";
import { boundedJson, privateNoStore, sameOriginWrite } from "@/lib/security/json-request";

const agreement = z.object({ agreed: z.literal(true), termsVersion: z.literal(PURCHASE_TERMS_VERSION) }).strict();

/** Reserved consent contract. V5 never creates an order or initiates payment. */
export async function POST(request: NextRequest) {
  const originError = sameOriginWrite(request);
  if (originError) return originError;
  const user = (await auth())?.user;
  const respond = (value: unknown, status: number) => NextResponse.json(value, { status, headers: privateNoStore });
  if (!user) return respond({ error: "unauthenticated" }, 401);
  const body = await boundedJson(request, 1024);
  if (!body.ok) return body.response;
  if (!agreement.safeParse(body.value).success) return respond({ error: "agreement_required" }, 400);
  return respond({ error: "payments_disabled", checkoutEnabled: CHECKOUT_ENABLED }, 503);
}
