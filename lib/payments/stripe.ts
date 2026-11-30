import Stripe from "stripe";
import { stripeConfiguration } from "./config";

export function stripeClient() {
  const config = stripeConfiguration();
  if (!config.configured) throw Error("Stripe configuration is incomplete");
  return new Stripe(config.secretKey,{maxNetworkRetries:2,timeout:15000});
}

export function checkoutOrigin() {
  const url = new URL(process.env.APP_ORIGIN ?? "");
  if (url.pathname!=="/" || url.search || url.hash || url.username || url.password
    || (url.protocol!=="https:" && !(process.env.NODE_ENV!=="production" && ["127.0.0.1","localhost"].includes(url.hostname)))) throw Error("Invalid checkout origin");
  return url.origin;
}

export function safeCheckoutUrl(value: string | null | undefined) {
  if (!value) return null;
  try { const url=new URL(value);return url.protocol==="https:" && url.hostname==="checkout.stripe.com" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
