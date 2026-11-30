import Stripe from "stripe";
import { stripeConfiguration } from "../lib/payments/environment.mjs";

// Run only with server-loaded credentials. This makes read-only provider calls.
const config=stripeConfiguration();
if(!config.configured)throw Error("Stripe environment configuration is incomplete");
try {
  const stripe=new Stripe(config.secretKey,{timeout:15000,maxNetworkRetries:2});
  const account=await stripe.accounts.retrieve(null);
  const endpoints=await stripe.webhookEndpoints.list({limit:100});
  const expected=new URL("/api/pay/stripe/webhook",process.env.APP_ORIGIN).href;
  const webhook=endpoints.data.find(e=>e.url===expected&&e.status==="enabled"&&e.livemode===config.live);
  const required=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired","charge.refunded","refund.updated","refund.failed","charge.dispute.created","charge.dispute.updated","charge.dispute.closed"];
  const eventCoverage=!!webhook&&required.every(t=>webhook.enabled_events.includes(t)||webhook.enabled_events.includes("*"));
  const ready=account.id===config.accountId&&account.country==="HK"&&eventCoverage&&(!config.live||(account.charges_enabled&&account.payouts_enabled&&account.details_submitted&&!account.requirements?.disabled_reason));
  console.log(JSON.stringify({mode:config.mode,accountMatches:account.id===config.accountId,country:account.country,chargesEnabled:account.charges_enabled,payoutsEnabled:account.payouts_enabled,detailsSubmitted:account.details_submitted,webhookConfigured:!!webhook,eventCoverage,ready}));
  if(!ready)process.exitCode=1;
}catch(error){console.error("Stripe account readiness check failed",error?.code??"provider_error");process.exitCode=1;}
