import { LEGAL_VERSION } from "@/lib/auth/security";

export const PURCHASE_TERMS_VERSION = `season-pass-stripe-2026-11-30+${LEGAL_VERSION}`;

export { checkoutEnabled, stripeConfiguration } from "./environment.mjs";
