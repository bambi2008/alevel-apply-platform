import { seasonPassOffer } from "./config";
import { checkoutEnabled } from "@/lib/payments/config";

/** Serialize only public offer fields into access gates. Never expose Stripe config. */
export function membershipOffer(){return {...seasonPassOffer(),checkoutEnabled:checkoutEnabled()}}
