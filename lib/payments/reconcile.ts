import { Prisma, type PrismaClient } from "@prisma/client";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { grantCalendarPass, lockMember, refreshGrantedMembership } from "@/lib/membership/grants";
import { stripeConfiguration } from "./config";
import { stripeClient } from "./stripe";

const terminalDispute=new Set(["won","lost","warning_closed"]);
export const disputesBlockAccess=(status:string)=>!["none","won","warning_closed"].includes(status);

/** Caller supplies only an owned order ID or a verified event's app metadata.
 * Provider calls stay outside the database transaction. */
export async function reconcileStripeOrder(orderId:string,options:{sessionId?:string;event?:{id:string;type:string;created?:number}}={},client:PrismaClient=db,stripe:Stripe=stripeClient(),now=new Date()) {
  const order=await client.paymentOrder.findUnique({where:{id:orderId}});
  if(!order || order.provider!=="stripe") return null;
  if(order.stripeAccountId!==stripeConfiguration().accountId)throw Error("Stripe account mismatch");
  const sessionId=order.checkoutSessionId??options.sessionId;
  if(!sessionId) return order;
  if(order.checkoutSessionId&&options.sessionId&&order.checkoutSessionId!==options.sessionId) throw Error("Session mismatch");
  const session=await stripe.checkout.sessions.retrieve(sessionId,{expand:["payment_intent.latest_charge"]});
  const config=stripeConfiguration();
  const pi=session.payment_intent && typeof session.payment_intent!=="string"?session.payment_intent:null;
  const charge=pi?.latest_charge&&typeof pi.latest_charge!=="string"?pi.latest_charge:null;
  if(session.livemode!==config.live || order.testPayment===config.live || session.mode!=="payment"
    || session.client_reference_id!==order.id || session.metadata?.app!=="qiaoshen" || session.metadata?.orderId!==order.id
    || session.metadata?.outTradeNo!==order.outTradeNo || session.amount_total!==order.amountFen || session.currency!==order.currency
    || (pi&&(pi.amount!==order.amountFen||pi.currency!==order.currency||pi.metadata.app!=="qiaoshen"||pi.metadata.orderId!==order.id||pi.livemode!==config.live))) throw Error("Stripe order verification failed");
  let dispute="none";
  let confirmedRefund=0;
  if(charge&&(charge.amount_refunded>0||order.refundedAmountFen>0)) {
    const refunds=await stripe.refunds.list({charge:charge.id,limit:100}).autoPagingToArray({limit:1000});
    confirmedRefund=refunds.filter(r=>r.status==="succeeded").reduce((sum,r)=>sum+r.amount,0);
  }
  if(charge&&(charge.disputed||order.disputeStatus!=="none")) {
    const list=await stripe.disputes.list({charge:charge.id,limit:1});
    dispute=list.data[0]?.status??"none";
  }
  const paid=session.status==="complete"&&session.payment_status==="paid"&&pi?.status==="succeeded"&&pi.amount_received===order.amountFen;
  return client.$transaction(async tx=>{
    const hasUser=order.userId?await lockMember(tx,order.userId):false;
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "PaymentOrder" WHERE "id"=${order.id} FOR UPDATE`);
    const current=await tx.paymentOrder.findUniqueOrThrow({where:{id:order.id}});
    if(options.event&&await tx.stripeEventReceipt.findUnique({where:{id:options.event.id}}))return current;
    // Refund amounts cannot go backwards if an earlier provider read races a later
    // event. A terminal dispute cannot be reopened by an older in-flight read.
    const refundedAmountFen=Math.max(current.refundedAmountFen,confirmedRefund);
    if(refundedAmountFen>current.amountFen)throw Error("Refund amount mismatch");
    const observedVersion=options.event?.created??Math.floor(+now/1000);
    const keepDispute=observedVersion<current.disputeVersion
      ||(observedVersion===current.disputeVersion&&current.disputeStatus==="lost")
      ||(terminalDispute.has(current.disputeStatus)&&!terminalDispute.has(dispute));
    const disputeStatus=keepDispute?current.disputeStatus:dispute;
    const blocked=refundedAmountFen===current.amountFen||disputesBlockAccess(disputeStatus);
    let status=current.status;
    if(paid)status="paid";
    else if(status!=="paid"&&session.status==="expired")status="closed";
    else if(status!=="paid"&&options.event?.type==="checkout.session.async_payment_failed")status="failed";
    let membershipEndsAt=current.membershipEndsAt;
    const grantId=`stripe:${current.id}`;
    const previousGrant=hasUser?await tx.membershipGrant.findUnique({where:{id:grantId}}):null;
    if(paid&&hasUser&&!previousGrant&&!blocked) {
      const grant=await grantCalendarPass(tx,{userId:current.userId!,id:grantId,orderId:current.id,months:current.months,now});
      membershipEndsAt=grant.endsAt;
    } else if(previousGrant) {
      const revokedAt=blocked?(previousGrant.revokedAt??now):null;
      await tx.membershipGrant.update({where:{id:grantId},data:{revokedAt}});
      await refreshGrantedMembership(tx,current.userId!,now);
    }
    const updated=await tx.paymentOrder.update({where:{id:current.id},data:{
      status,checkoutSessionId:session.id,providerChargeId:pi?.id??current.providerChargeId,
      paidAt:paid?(current.paidAt??now):current.paidAt,membershipEndsAt,refundedAmountFen,disputeStatus,
      disputeVersion:dispute!=="none"||current.disputeStatus!=="none"?Math.max(observedVersion,current.disputeVersion):current.disputeVersion,
      reviewRequired:(paid&&!hasUser)||(refundedAmountFen>0&&refundedAmountFen<current.amountFen),
    }});
    if(options.event)await tx.stripeEventReceipt.create({data:{id:options.event.id,type:options.event.type}});
    return updated;
  });
}
