import { LEGAL_VERSION } from "@/lib/auth/security";

/** V5 has no payment channel. Environment settings cannot enable checkout. */
export const CHECKOUT_ENABLED = false;
export const PURCHASE_TERMS_VERSION = `season-pass-2026-11-28+${LEGAL_VERSION}`;
