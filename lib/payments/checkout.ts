import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { seasonPassOffer } from "@/lib/membership/config";
import { lockMember } from "@/lib/membership/grants";
import { PURCHASE_TERMS_VERSION, stripeConfiguration } from "./config";
import { checkoutOrigin, safeCheckoutUrl, stripeClient } from "./stripe";

export async function createStripeCheckout(input:{userId:string;requestId:string;locale:"en"|"zh-CN"},client:PrismaClient=db,stripe:Stripe=stripeClient(),now=new Date()) {
  const config=stripeConfiguration();
  const offer=seasonPassOffer();
  const account=await stripe.accounts.retrieve(null);
  if(account.id!==config.accountId || (config.live&&!account.charges_enabled))throw Error("Stripe account is not ready");
  const order=await client.$transaction(async tx=>{
    if (!await lockMember(tx,input.userId)) throw Error("Account unavailable");
    const requestKey=`stripe:${input.userId}:${input.requestId}`;
    const existing=await tx.paymentOrder.findUnique({where:{requestKey}});
    if(existing) return existing;
    return tx.paymentOrder.create({data:{
      requestKey,outTradeNo:`qs${randomBytes(14).toString("hex")}`,userId:input.userId,
      amountFen:offer.priceFen,months:offer.months,currency:"cny",provider:"stripe",payway:"stripe",stripeAccountId:config.accountId,
      agreedAt:now,paymentDataConsentAt:now,termsVersion:PURCHASE_TERMS_VERSION,testPayment:!config.live,
      refundLedgerReady:true,
    }});
  });
  if(order.status!=="pending") return {orderId:order.id,checkoutUrl:null};
  if(order.checkoutSessionId) return {orderId:order.id,checkoutUrl:safeCheckoutUrl(order.checkoutUrl)};
  // Stripe's idempotency retention is finite. Never reuse an abandoned old key
  // to create a second session; a fresh user action must create a fresh order.
  if(+now-+order.createdAt>=30*60_000) {
    await client.paymentOrder.updateMany({where:{id:order.id,status:"pending",checkoutSessionId:null},data:{status:"closed"}});
    return {orderId:order.id,checkoutUrl:null};
  }
  const user=await client.user.findUniqueOrThrow({where:{id:input.userId},select:{email:true}});
  const origin=checkoutOrigin();
  const metadata={app:"qiaoshen",orderId:order.id,outTradeNo:order.outTradeNo};
  const session=await stripe.checkout.sessions.create({
    mode:"payment",client_reference_id:order.id,metadata,payment_intent_data:{metadata},
    // Hosted WeChat QR payments require the web client, including when
    // Dashboard-managed dynamic payment methods select the offered wallets.
    payment_method_options:{wechat_pay:{client:"web"}},
    ...(user.email?{customer_email:user.email}:{}),
    line_items:[{quantity:1,price_data:{currency:order.currency,unit_amount:order.amountFen,
      product_data:{name:`QiaoShen · Exam Season Pass · ${order.months} calendar months`}}}],
    success_url:`${origin}/${input.locale}/purchase/orders/${order.id}?checkout=returned`,
    cancel_url:`${origin}/${input.locale}/purchase/orders/${order.id}?checkout=cancelled`,
    locale:input.locale==="en"?"en":"zh",expires_at:Math.floor(+order.createdAt/1000)+60*60,
  },{idempotencyKey:`qiaoshen-checkout-${order.id}`});
  const url=safeCheckoutUrl(session.url);
  if(!url || session.livemode!==config.live || session.client_reference_id!==order.id) throw Error("Unexpected Checkout session");
  await client.paymentOrder.update({where:{id:order.id},data:{checkoutSessionId:session.id,checkoutUrl:url}});
  return {orderId:order.id,checkoutUrl:url};
}

/** A signature proves sender identity; all amounts and entitlement decisions
 * still come from a freshly retrieved canonical Checkout/PaymentIntent. */
export async function orderIdForStripeEvent(event:Stripe.Event,stripe:Stripe=stripeClient()) {
  if(event.type.startsWith("checkout.session.")) {
    const session=event.data.object as Stripe.Checkout.Session;
    return session.metadata?.app==="qiaoshen"?{orderId:session.metadata.orderId,sessionId:session.id}:null;
  }
  const object=event.data.object as {payment_intent?:string|{id:string}|null;charge?:string|{id:string}|null};
  let intent=object.payment_intent;
  if(!intent&&object.charge){const charge=await stripe.charges.retrieve(typeof object.charge==="string"?object.charge:object.charge.id);intent=charge.payment_intent;}
  if(!intent)return null;
  const pi=await stripe.paymentIntents.retrieve(typeof intent==="string"?intent:intent.id);
  if(pi.metadata.app!=="qiaoshen")return null;
  const sessions=await stripe.checkout.sessions.list({payment_intent:pi.id,limit:1});
  return {orderId:pi.metadata.orderId,sessionId:sessions.data[0]?.id};
}
