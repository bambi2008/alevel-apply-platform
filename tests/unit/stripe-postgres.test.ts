import { PrismaClient } from "@prisma/client";
import type Stripe from "stripe";
import { afterAll,beforeEach,describe,expect,it,vi } from "vitest";
import { createStripeCheckout } from "@/lib/payments/checkout";
import { reconcileStripeOrder } from "@/lib/payments/reconcile";
import { isMembershipActive,TRIAL_DURATION_MS } from "@/lib/membership/policy";
import { membershipAccess } from "@/lib/membership/access";
import { startStudyAttempt } from "@/lib/tests/study-attempts";
import { getReleasedPracticeQuestions } from "@/lib/tests/practice-banks";
import { reserveFeedback } from "@/lib/ai/feedback-quota";

const fixture=process.env.MEMBERSHIP_TEST_DATABASE_URL;
if(fixture){const u=new URL(fixture);if(!["localhost","127.0.0.1"].includes(u.hostname)||!/^\/qiaoshen_membership_\d+_test$/.test(u.pathname))throw Error("Unsafe Stripe fixture");}
const db=fixture?new PrismaClient({datasources:{db:{url:fixture}},log:[]}):null;
afterAll(async()=>{vi.unstubAllEnvs();await db?.$disconnect()});
describe.skipIf(!db)("Stripe PostgreSQL order and entitlement boundaries",()=>{
  let sessions:Map<string,Stripe.Checkout.Session>;
  let requests:unknown[];
  let stripe:Stripe;
  let userId:string;
  const now=new Date();
  beforeEach(async()=>{
    vi.stubEnv("STRIPE_MODE","test");vi.stubEnv("STRIPE_SECRET_KEY","sk_test_fixtureKeyWithoutNetwork123");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET","whsec_fixtureSigningKey123");vi.stubEnv("STRIPE_ACCOUNT_ID","acct_fixture");
    vi.stubEnv("APP_ORIGIN","http://127.0.0.1:3147");
    await db!.stripeEventReceipt.deleteMany();await db!.stripeRefundState.deleteMany();await db!.membershipGrant.deleteMany();await db!.paymentComplaint.deleteMany();await db!.paymentOrder.deleteMany();await db!.user.deleteMany();
    const user=await db!.user.create({data:{email:"stripe-fixture@example.invalid",membership:{create:{plan:"trial",startsAt:now,endsAt:new Date(+now+TRIAL_DURATION_MS)}}}});userId=user.id;
    sessions=new Map();requests=[];
    const byKey=new Map();
    stripe={accounts:{retrieve:async()=>({id:"acct_fixture",charges_enabled:true})},checkout:{sessions:{
      create:async(body:Record<string,unknown>,options:{idempotencyKey:string})=>{
        if(byKey.has(options.idempotencyKey))return byKey.get(options.idempotencyKey);
        requests.push(body);const id=`cs_test_${requests.length}`;
        const session={id,mode:"payment",client_reference_id:body.client_reference_id,metadata:body.metadata,amount_total:39900,currency:"cny",livemode:false,status:"open",payment_status:"unpaid",payment_intent:null,url:`https://checkout.stripe.com/c/pay/${id}`} as Stripe.Checkout.Session;
        sessions.set(id,session);byKey.set(options.idempotencyKey,session);return session;
      },retrieve:async(id:string)=>structuredClone(sessions.get(id)),
    }},disputes:{list:async()=>({data:[{status:dispute}]})},refunds:{list:({charge:chargeId}:{charge:string})=>({autoPagingToArray:async()=>{
      const session=[...sessions.values()].find(s=>s.payment_intent&&typeof s.payment_intent!=="string"&&typeof s.payment_intent.latest_charge!=="string"&&s.payment_intent.latest_charge?.id===chargeId)!;
      const amount=((session.payment_intent as Stripe.PaymentIntent).latest_charge as Stripe.Charge).amount_refunded;
      return amount?[{id:`${refundIdPrefix}_${chargeId}${refundIdSuffix}`,status:refundStatus,amount,currency:"cny"}]:[];
    }})}} as unknown as Stripe;
    dispute="none";
    refundStatus="succeeded";
    refundIdSuffix="";
    refundIdPrefix="re";
  });
  let dispute="none";
  let refundStatus="succeeded";
  let refundIdSuffix="";
  let refundIdPrefix="re";
  async function checkout(requestId="same-request"){return createStripeCheckout({userId,requestId,locale:"en"},db!,stripe,now)}
  function pay(sessionId:string){
    const s=sessions.get(sessionId)!;
    s.status="complete";s.payment_status="paid";
    s.payment_intent={id:`pi_${sessionId}`,status:"succeeded",amount:39900,amount_received:39900,currency:"cny",livemode:false,metadata:s.metadata,
      latest_charge:{id:`ch_${sessionId}`,amount_refunded:0,disputed:false}} as unknown as Stripe.PaymentIntent;
  }
  function charge(sessionId:string){return (sessions.get(sessionId)!.payment_intent as Stripe.PaymentIntent).latest_charge as Stripe.Charge}
  async function paid(requestId="same-request",at=now){const result=await checkout(requestId);const o=await db!.paymentOrder.findUniqueOrThrow({where:{id:result.orderId}});pay(o.checkoutSessionId!);await reconcileStripeOrder(o.id,{},db!,stripe,at);return o;}
  it("creates one account-bound server-priced order and one Checkout session under concurrent retries",async()=>{
    const [a,b]=await Promise.all([checkout(),checkout()]);expect(a).toEqual(b);expect(requests).toHaveLength(1);
    expect(await db!.paymentOrder.count()).toBe(1);expect(await db!.membershipGrant.count()).toBe(0);
    expect(requests[0]).toMatchObject({mode:"payment",client_reference_id:a.orderId,
      payment_method_options:{wechat_pay:{client:"web"}},
      line_items:[{quantity:1,price_data:{currency:"cny",unit_amount:39900}}]});
    expect(requests[0]).not.toHaveProperty("payment_method_types");
    const o=await db!.paymentOrder.findUniqueOrThrow({where:{id:a.orderId}});expect(o.paymentDataConsentAt).toEqual(now);expect(o.testPayment).toBe(true);
  });
  it("does not grant on an unpaid session or a browser return",async()=>{
    const r=await checkout();await reconcileStripeOrder(r.orderId,{},db!,stripe,now);
    expect(await db!.membershipGrant.count()).toBe(0);expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
  });
  it("waits for a confirmed WeChat payment, grants once and waits for its asynchronous refund",async()=>{
    const result=await checkout("wechat-qr");
    const order=await db!.paymentOrder.findUniqueOrThrow({where:{id:result.orderId}});
    const session=sessions.get(order.checkoutSessionId!)!;
    session.payment_intent={id:`pi_${session.id}`,status:"requires_action",amount:39900,amount_received:0,
      currency:"cny",livemode:false,metadata:session.metadata,latest_charge:null} as Stripe.PaymentIntent;
    await reconcileStripeOrder(order.id,{},db!,stripe,now);
    expect(await db!.membershipGrant.count()).toBe(0);

    session.status="complete";
    (session.payment_intent as Stripe.PaymentIntent).status="processing";
    await reconcileStripeOrder(order.id,{event:{id:"evt_wechat_processing",type:"checkout.session.completed"}},db!,stripe,now);
    expect(await db!.membershipGrant.count()).toBe(0);
    expect((await db!.paymentOrder.findUniqueOrThrow({where:{id:order.id}})).status).toBe("pending");

    pay(session.id);
    charge(session.id).payment_method_details={type:"wechat_pay",wechat_pay:{}} as Stripe.Charge.PaymentMethodDetails;
    const success={id:"evt_wechat_paid",type:"checkout.session.async_payment_succeeded"};
    await reconcileStripeOrder(order.id,{event:success},db!,stripe,now);
    const grant=await db!.membershipGrant.findUniqueOrThrow({where:{orderId:order.id}});
    await reconcileStripeOrder(order.id,{event:success},db!,stripe,now);
    expect(await db!.membershipGrant.count({where:{orderId:order.id}})).toBe(1);
    expect(await db!.stripeEventReceipt.count({where:{id:success.id}})).toBe(1);

    // The real WeChat sandbox refund uses pyr_, unlike the card refund re_.
    refundIdPrefix="pyr";
    charge(session.id).amount_refunded=39900;refundStatus="pending";
    await reconcileStripeOrder(order.id,{event:{id:"evt_wechat_refund_pending",type:"refund.updated"}},db!,stripe,now);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{id:grant.id}})).revokedAt).toBeNull();
    expect((await db!.paymentOrder.findUniqueOrThrow({where:{id:order.id}})).refundedAmountFen).toBe(0);

    refundStatus="succeeded";
    await reconcileStripeOrder(order.id,{event:{id:"evt_wechat_refunded",type:"refund.updated"}},db!,stripe,now);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{id:grant.id}})).revokedAt).not.toBeNull();
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
    expect((await db!.paymentOrder.findUniqueOrThrow({where:{id:order.id}})).refundedAmountFen).toBe(39900);
  });
  it("grants once under concurrent distinct notifications, keeping the trial and extending three calendar months",async()=>{
    const r=await checkout();const o=await db!.paymentOrder.findUniqueOrThrow({where:{id:r.orderId}});pay(o.checkoutSessionId!);
    await Promise.all([1,2,3].map(i=>reconcileStripeOrder(o.id,{event:{id:`evt_${i}`,type:"checkout.session.completed"}},db!,stripe,now)));
    expect(await db!.membershipGrant.count({where:{orderId:o.id}})).toBe(1);expect(await db!.stripeEventReceipt.count()).toBe(3);
    const grant=await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}});expect(grant.startsAt).toEqual(new Date(+now+TRIAL_DURATION_MS));
    const first=await db!.membership.findUniqueOrThrow({where:{userId}});
    await reconcileStripeOrder(o.id,{event:{id:"evt_1",type:"checkout.session.completed"}},db!,stripe,now);
    expect(await db!.membership.findUniqueOrThrow({where:{userId}})).toEqual(first);
  });
  it.each(["amount","currency","identity","environment","account"])("rejects a mismatched %s before touching access",async kind=>{
    const r=await checkout();const o=await db!.paymentOrder.findUniqueOrThrow({where:{id:r.orderId}});const s=sessions.get(o.checkoutSessionId!)!;pay(s.id);
    if(kind==="amount")s.amount_total=1;if(kind==="currency")s.currency="usd";if(kind==="identity")s.client_reference_id="other";if(kind==="environment")s.livemode=true;
    if(kind==="account")await db!.paymentOrder.update({where:{id:o.id},data:{stripeAccountId:"acct_other"}});
    await expect(reconcileStripeOrder(o.id,{},db!,stripe,now)).rejects.toThrow();expect(await db!.membershipGrant.count()).toBe(0);
  });
  it("records a partial refund for review without cancelling a whole entitlement",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=10000;
    const result=await reconcileStripeOrder(o.id,{},db!,stripe,now);expect(result).toMatchObject({refundedAmountFen:10000,reviewRequired:true});
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).toBeNull();
  });
  it("rejects an unknown refund identifier without changing paid access",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;refundIdPrefix="unexpected";
    await expect(reconcileStripeOrder(o.id,{},db!,stripe,now)).rejects.toThrow("Invalid canonical refund");
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).toBeNull();
    expect((await db!.paymentOrder.findUniqueOrThrow({where:{id:o.id}})).refundedAmountFen).toBe(0);
  });
  it.each(["pending","failed"])("does not revoke access for a %s refund",async status=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;refundStatus=status;
    const result=await reconcileStripeOrder(o.id,{},db!,stripe,now);expect(result!.refundedAmountFen).toBe(0);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).toBeNull();
  });
  it("restores access when a previously successful refund fails, and ignores stale success for that same refund",async()=>{
    const o=await paid();const original=await db!.membership.findUniqueOrThrow({where:{userId}});
    charge(o.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
    refundStatus="failed";
    const recovered=await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect(recovered!.refundedAmountFen).toBe(0);
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).endsAt).toEqual(original.endsAt);
    refundStatus="succeeded";
    const stale=await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect(stale!.refundedAmountFen).toBe(0);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).toBeNull();
  });
  it("counts a new successful refund ID after an earlier refund failed",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;
    refundStatus="failed";await reconcileStripeOrder(o.id,{},db!,stripe,now);
    refundIdSuffix="_retry";refundStatus="succeeded";
    const result=await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect(result!.refundedAmountFen).toBe(39900);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).not.toBeNull();
  });
  it("preserves historical aggregate-only refunds when no individual refund history is available",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(o.id,{},db!,stripe,now);
    await db!.stripeRefundState.deleteMany({where:{orderId:o.id}});
    await db!.paymentOrder.update({where:{id:o.id},data:{refundLedgerReady:false}});
    charge(o.checkoutSessionId!).amount_refunded=0;
    const result=await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect(result!.refundedAmountFen).toBe(39900);
    expect(result!.refundLedgerReady).toBe(false);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).not.toBeNull();
  });
  it("a full refund preserves the unexpired trial rather than deleting all membership",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(o.id,{},db!,stripe,now);
    const m=await db!.membership.findUniqueOrThrow({where:{userId}});expect(m.plan).toBe("trial");expect(m.endsAt).toEqual(new Date(+now+TRIAL_DURATION_MS));
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).not.toBeNull();
  });
  it("refunding a renewal preserves a different paid order and its original expiry",async()=>{
    const first=await paid("first");const initial=await db!.membership.findUniqueOrThrow({where:{userId}});
    const second=await paid("second");charge(second.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(second.id,{},db!,stripe,now);
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).endsAt).toEqual(initial.endsAt);
    expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:first.id}})).revokedAt).toBeNull();
  });
  it("does not bridge a refunded earlier interval into a still-paid future renewal",async()=>{
    const first=await paid("first");const second=await paid("second");charge(first.checkoutSessionId!).amount_refunded=39900;
    const later=new Date(+now+TRIAL_DURATION_MS+1000);await reconcileStripeOrder(first.id,{},db!,stripe,later);
    const m=await db!.membership.findUniqueOrThrow({where:{userId}});expect(isMembershipActive(m,later)).toBe(false);
    expect(m.startsAt).toEqual((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:second.id}})).startsAt);
  });
  it("activates a retained future renewal after a refund during the trial without another provider event",async()=>{
    const first=await paid("first");const second=await paid("second");
    charge(first.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(first.id,{},db!,stripe,now);
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
    const grant=await db!.membershipGrant.findUniqueOrThrow({where:{orderId:second.id}});
    const gap=new Date(+now+TRIAL_DURATION_MS+1000);
    expect((await membershipAccess(userId,gap,db!)).active).toBe(false);
    const active=await membershipAccess(userId,new Date(+grant.startsAt+1000),db!);
    expect(active.active).toBe(true);
    expect(active.membership?.endsAt).toEqual(grant.endsAt);
    const future=new Date(+grant.startsAt+1000);
    const question=getReleasedPracticeQuestions("tmua")[0];
    await startStudyAttempt(userId,{mode:"practice",testId:"tmua",questionIds:[question.id],locale:"en"},db!,future);
    expect(await db!.studyAttempt.count({where:{userId}})).toBe(1);
    expect((await reserveFeedback({userId,cacheKey:"retained-renewal",kind:"general"},db!,future)).state).toBe("reserved");
  });
  it("extends the actual active grant when a new purchase follows a previously refunded gap",async()=>{
    const first=await paid("first");const second=await paid("second");
    charge(first.checkoutSessionId!).amount_refunded=39900;
    await reconcileStripeOrder(first.id,{},db!,stripe,now);
    const retained=await db!.membershipGrant.findUniqueOrThrow({where:{orderId:second.id}});
    const third=await paid("third",new Date(+retained.startsAt+1000));
    const renewal=await db!.membershipGrant.findUniqueOrThrow({where:{orderId:third.id}});
    expect(renewal.startsAt).toEqual(retained.endsAt);
  });
  it("suspends the disputed order and restores its original interval when the dispute is won",async()=>{
    const o=await paid();const original=await db!.membership.findUniqueOrThrow({where:{userId}});
    charge(o.checkoutSessionId!).disputed=true;dispute="needs_response";await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
    dispute="won";await reconcileStripeOrder(o.id,{},db!,stripe,now);expect((await db!.membership.findUniqueOrThrow({where:{userId}})).endsAt).toEqual(original.endsAt);
  });
  it("never reduces a recorded refund when a stale provider response arrives later",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).amount_refunded=39900;await reconcileStripeOrder(o.id,{},db!,stripe,now);
    charge(o.checkoutSessionId!).amount_refunded=0;const result=await reconcileStripeOrder(o.id,{},db!,stripe,now);
    expect(result!.refundedAmountFen).toBe(39900);expect((await db!.membership.findUniqueOrThrow({where:{userId}})).plan).toBe("trial");
  });
  it("does not restore a lost dispute using an older event's stale won-state read",async()=>{
    const o=await paid();charge(o.checkoutSessionId!).disputed=true;dispute="lost";
    const epoch=Math.floor(+now/1000)+10;
    await reconcileStripeOrder(o.id,{event:{id:"evt_newer",type:"charge.dispute.closed",created:epoch}},db!,stripe,now);
    dispute="won";
    const result=await reconcileStripeOrder(o.id,{event:{id:"evt_older",type:"charge.dispute.closed",created:epoch-10}},db!,stripe,now);
    expect(result!.disputeStatus).toBe("lost");expect((await db!.membershipGrant.findUniqueOrThrow({where:{orderId:o.id}})).revokedAt).not.toBeNull();
  });
  it("records orphaned payment for support and never recreates a deleted account",async()=>{
    const r=await checkout();const o=await db!.paymentOrder.findUniqueOrThrow({where:{id:r.orderId}});pay(o.checkoutSessionId!);await db!.user.delete({where:{id:userId}});
    expect(await reconcileStripeOrder(o.id,{},db!,stripe,now)).toMatchObject({status:"paid",reviewRequired:true,userId:null});expect(await db!.user.count()).toBe(0);
  });
});
