import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripeConfiguration } from "@/lib/payments/config";
import { stripeClient } from "@/lib/payments/stripe";
import { orderIdForStripeEvent } from "@/lib/payments/checkout";
import { reconcileStripeOrder } from "@/lib/payments/reconcile";

export const runtime="nodejs";
const supported=new Set(["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired","charge.refunded","refund.updated","refund.failed","charge.dispute.created","charge.dispute.updated","charge.dispute.closed"]);

export async function POST(request:NextRequest) {
  const config=stripeConfiguration();
  if(!config.configured)return NextResponse.json({error:"unavailable"},{status:503});
  const signature=request.headers.get("stripe-signature");
  if(!signature)return NextResponse.json({error:"invalid_signature"},{status:400});
  const reader=request.body?.getReader();
  if(!reader)return NextResponse.json({error:"invalid_body"},{status:400});
  const chunks:Uint8Array[]=[];let length=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>512_000){await reader.cancel();return NextResponse.json({error:"too_large"},{status:413})}chunks.push(value);}}
  finally{reader.releaseLock()}
  const stripe=stripeClient();
  let event;
  try{event=stripe.webhooks.constructEvent(Buffer.concat(chunks),signature,config.webhookSecret,300)}
  catch{return NextResponse.json({error:"invalid_signature"},{status:400})}
  if(event.livemode!==config.live||(event.account&&event.account!==config.accountId))return NextResponse.json({error:"wrong_environment"},{status:400});
  if(!supported.has(event.type))return NextResponse.json({received:true});
  try {
    if(await db.stripeEventReceipt.findUnique({where:{id:event.id}}))return NextResponse.json({received:true});
    const target=await orderIdForStripeEvent(event,stripe);
    if(target?.orderId)await reconcileStripeOrder(target.orderId,{...target,event:{id:event.id,type:event.type,created:event.created}},db,stripe);
    return NextResponse.json({received:true});
  } catch {
    // Never log the raw event, signature, credentials or customer details.
    console.error("[stripe] verified event reconciliation failed",event.id,event.type);
    return NextResponse.json({error:"reconciliation_failed"},{status:500});
  }
}
