import { Prisma, type PrismaClient, type PaymentOrder } from "@prisma/client";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { grantCalendarPass, lockMember, refreshGrantedMembership } from "@/lib/membership/grants";
import { stripeConfiguration } from "./config";
import { stripeClient } from "./stripe";

const terminalDispute=new Set(["won","lost","warning_closed"]);
export const disputesBlockAccess=(status:string)=>!["none","won","warning_closed"].includes(status);

const refundStatuses=new Set(["pending","requires_action","succeeded","failed","canceled"]);
const terminalRefund=new Set(["failed","canceled"]);

async function mergeRefundStates(tx:Prisma.TransactionClient,order:PaymentOrder,refunds:Stripe.Refund[]) {
  for(const refund of refunds) {
    // Canonical wallet refunds (including WeChat Pay) can use pyr_ IDs.
    if(!/^(?:re|pyr)_/.test(refund.id)||!Number.isSafeInteger(refund.amount)||refund.amount<=0||refund.amount>order.amountFen
      ||refund.currency!==order.currency||!refund.status||!refundStatuses.has(refund.status))throw Error("Invalid canonical refund");
    const previous=await tx.stripeRefundState.findUnique({where:{id:refund.id}});
    if(previous&&(previous.orderId!==order.id||previous.amountFen!==refund.amount))throw Error("Refund identity mismatch");
    if(!previous) await tx.stripeRefundState.create({data:{id:refund.id,orderId:order.id,amountFen:refund.amount,status:refund.status}});
    else {
      // Failure/cancellation is terminal for this refund ID. A refund retry has
      // a new ID; a stale success must not revoke access again after failure.
      const keep=terminalRefund.has(previous.status)
        ||(previous.status==="succeeded"&&["pending","requires_action"].includes(refund.status));
      if(!keep&&previous.status!==refund.status)await tx.stripeRefundState.update({where:{id:refund.id},data:{status:refund.status}});
    }
  }
  const total=await tx.stripeRefundState.aggregate({where:{orderId:order.id,status:"succeeded"},_sum:{amountFen:true}});
  const confirmed=total._sum.amountFen??0;
  const refundLedgerReady=order.refundLedgerReady||order.refundedAmountFen===0;
  // Historical aggregate-only refunds lack individual IDs. Preserve their
  // recorded balance and flag a later failure for review rather than guessing.
  return {refundLedgerReady,refundedAmountFen:refundLedgerReady?confirmed:Math.max(order.refundedAmountFen,confirmed),
    legacyRefundReview:!refundLedgerReady&&refunds.some(r=>r.status&&terminalRefund.has(r.status))};
}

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
  const refunds=charge?await stripe.refunds.list({charge:charge.id,limit:100}).autoPagingToArray({limit:1000}):[];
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
    // Merge individual canonical refunds before summing: a succeeded refund can
    // later fail, while stale snapshots must not erase newer refund facts.
    const {refundedAmountFen,refundLedgerReady,legacyRefundReview}=await mergeRefundStates(tx,current,refunds);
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
      paidAt:paid?(current.paidAt??now):current.paidAt,membershipEndsAt,refundedAmountFen,refundLedgerReady,disputeStatus,
      disputeVersion:dispute!=="none"||current.disputeStatus!=="none"?Math.max(observedVersion,current.disputeVersion):current.disputeVersion,
      reviewRequired:(paid&&!hasUser)||(refundedAmountFen>0&&refundedAmountFen<current.amountFen)||legacyRefundReview,
    }});
    if(options.event)await tx.stripeEventReceipt.create({data:{id:options.event.id,type:options.event.type}});
    return updated;
  });
}
