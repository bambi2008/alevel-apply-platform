import Stripe from "stripe";
import path from "node:path";
import {readFile,writeFile,rename,stat} from "node:fs/promises";

// Server-only setup. Load the API key with Node's --env-file; never pass a key
// as an argument or print the returned signing secret.
const targetArg=process.argv.find(v=>v.startsWith("--save-env="));
if(!targetArg)throw Error("Pass --save-env=/absolute/path/.env.production");
const target=path.resolve(targetArg.slice("--save-env=".length));
if(!path.isAbsolute(targetArg.slice("--save-env=".length))||!/^\.env(?:\.[A-Za-z0-9_-]+)?$/.test(path.basename(target))||!(await stat(target)).isFile())throw Error("Existing absolute runtime .env file required");
const mode=process.env.STRIPE_MODE;
const key=process.env.STRIPE_SECRET_KEY??"";
const origin=new URL(process.env.APP_ORIGIN??"");
if(!["test","live"].includes(mode)||!new RegExp(`^(sk|rk)_${mode}_[A-Za-z0-9]{10,}$`).test(key)||origin.protocol!=="https:"||origin.pathname!=="/"||origin.search||origin.hash)throw Error("Invalid Stripe setup environment");
const events=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired","charge.refunded","refund.updated","refund.failed","charge.dispute.created","charge.dispute.updated","charge.dispute.closed"];
try{
  const stripe=new Stripe(key,{maxNetworkRetries:2,timeout:15000});
  const account=await stripe.accounts.retrieve(null);
  if(account.id!==process.env.STRIPE_ACCOUNT_ID||account.country!=="HK")throw Error("Account mismatch");
  const url=new URL("/api/pay/stripe/webhook",origin).href;
  const endpoints=await stripe.webhookEndpoints.list({limit:100});
  const existing=endpoints.data.find(e=>e.url===url&&e.livemode===(mode==="live"));
  if(existing){
    if(!process.env.STRIPE_WEBHOOK_SECRET)throw Error("Existing endpoint: configure its signing secret through the secure server environment");
    console.log("Stripe endpoint already exists; run the read-only readiness check");
  }else{
    const endpoint=await stripe.webhookEndpoints.create({url,enabled_events:events,api_version:"2026-11-18.endive",description:`QiaoShen ${mode} one-time pass fulfillment`},{idempotencyKey:`qiaoshen-webhook-${mode}-${origin.hostname}`});
    if(!endpoint.secret)throw Error("No signing secret returned");
    const previous=await readFile(target,"utf8");
    const lines=previous.split(/\r?\n/).filter(line=>!/^\s*STRIPE_WEBHOOK_SECRET\s*=/.test(line));
    const temporary=`${target}.stripe-${process.pid}.tmp`;
    await writeFile(temporary,lines.join("\n").trimEnd()+`\nSTRIPE_WEBHOOK_SECRET='${endpoint.secret}'\n`,{mode:0o600,flag:"wx"});
    await rename(temporary,target);
    console.log("Stripe webhook created; signing secret saved to the protected runtime environment without display");
  }
}catch(error){console.error("Stripe webhook setup did not complete",error?.code??"setup_error");process.exitCode=1;}
