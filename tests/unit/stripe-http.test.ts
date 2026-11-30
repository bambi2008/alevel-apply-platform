import Stripe from "stripe";
import { NextRequest } from "next/server";
import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
const m=vi.hoisted(()=>({auth:vi.fn(),limit:vi.fn(),create:vi.fn(),receipt:vi.fn(),target:vi.fn(),reconcile:vi.fn()}));
vi.mock("@/auth",()=>({auth:m.auth}));
vi.mock("@/lib/security/rate-limit",()=>({rateLimitKey:()=>"fixture",consumePersistentRateLimit:m.limit}));
vi.mock("@/lib/db",()=>({db:{stripeEventReceipt:{findUnique:m.receipt}}}));
vi.mock("@/lib/payments/checkout",()=>({createStripeCheckout:m.create,orderIdForStripeEvent:m.target}));
vi.mock("@/lib/payments/reconcile",()=>({reconcileStripeOrder:m.reconcile}));
import { POST as orderPost } from "@/app/api/pay/orders/route";
import { POST as webhookPost } from "@/app/api/pay/stripe/webhook/route";
import { PURCHASE_TERMS_VERSION,checkoutEnabled,stripeConfiguration } from "@/lib/payments/config";
const secret="whsec_fixtureSigningKeyForLocalTests123";
const fixtureEnv={STRIPE_MODE:"test",STRIPE_SECRET_KEY:"sk_test_fixtureApiKeyForLocalTests123",STRIPE_WEBHOOK_SECRET:secret,STRIPE_ACCOUNT_ID:"acct_fixture",PAYMENTS_ENABLED:"true"};
beforeEach(()=>{vi.resetAllMocks();for(const [k,v]of Object.entries(fixtureEnv))vi.stubEnv(k,v);vi.stubEnv("APP_ORIGIN","https://example.test");m.auth.mockResolvedValue({user:{id:"owner"}});m.limit.mockResolvedValue({allowed:true});m.receipt.mockResolvedValue(null);m.target.mockResolvedValue({orderId:"order"});});
afterEach(()=>{vi.unstubAllEnvs()});
const agreement={agreed:true,paymentDataConsent:true,termsVersion:PURCHASE_TERMS_VERSION,requestId:"550e8400-e29b-41d4-a716-446655440000",locale:"en"};
function orderRequest(body:unknown=agreement,origin="https://example.test"){return new NextRequest("https://example.test/api/pay/orders",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)})}
function eventRequest(event:Record<string,unknown>,timestamp?:number,signature?:string){const payload=JSON.stringify(event);return new NextRequest("https://example.test/api/pay/stripe/webhook",{method:"POST",body:payload,headers:{"stripe-signature":signature??Stripe.webhooks.generateTestHeaderString({payload,secret,timestamp})}})}
const event={id:"evt_fixture",object:"event",type:"checkout.session.completed",livemode:false,data:{object:{}}};

describe("Stripe configuration",()=>{
  it("requires matching modes and never enables test-card checkout on public production",()=>{
    expect(checkoutEnabled(fixtureEnv)).toBe(true);expect(checkoutEnabled({...fixtureEnv,NODE_ENV:"production",APP_ORIGIN:"https://qiaoshenedu.com"})).toBe(false);
    expect(checkoutEnabled({...fixtureEnv,NODE_ENV:"production",APP_ORIGIN:"https://beta.qiaoshenedu.com"})).toBe(true);
    expect(stripeConfiguration({...fixtureEnv,STRIPE_MODE:"live"}).configured).toBe(false);
    expect(checkoutEnabled({...fixtureEnv,STRIPE_WEBHOOK_SECRET:""})).toBe(false);
    expect(checkoutEnabled({...fixtureEnv,PAYMENTS_ENABLED:"false"})).toBe(false);
  });
});
describe("Stripe order creation HTTP boundary",()=>{
  it("requires login, same-origin writes and both current explicit consents",async()=>{
    expect((await orderPost(orderRequest(agreement,"https://other.test"))).status).toBe(403);
    m.auth.mockResolvedValueOnce(null);expect((await orderPost(orderRequest())).status).toBe(401);
    for(const body of [{...agreement,agreed:false},{...agreement,paymentDataConsent:false},{...agreement,termsVersion:"old"},{...agreement,amountFen:1},{...agreement,userId:"other"}])expect((await orderPost(orderRequest(body))).status).toBe(400);
    expect(m.create).not.toHaveBeenCalled();
  });
  it("uses the authenticated user and throttles repeated creation",async()=>{
    m.create.mockResolvedValue({orderId:"order",checkoutUrl:"https://checkout.stripe.com/c/pay/fixture"});
    expect((await orderPost(orderRequest())).status).toBe(200);
    expect(m.create.mock.calls[0][0]).toMatchObject({userId:"owner",requestId:agreement.requestId,locale:"en"});
    m.limit.mockResolvedValueOnce({allowed:false});expect((await orderPost(orderRequest())).status).toBe(429);expect(m.create).toHaveBeenCalledOnce();
  });
});
describe("Stripe raw-body signed webhook",()=>{
  it("rejects forged, expired or wrong-environment notifications",async()=>{
    expect((await webhookPost(eventRequest(event,undefined,"forged"))).status).toBe(400);
    expect((await webhookPost(eventRequest(event,Math.floor(Date.now()/1000)-600))).status).toBe(400);
    expect((await webhookPost(eventRequest({...event,livemode:true}))).status).toBe(400);
    expect(m.target).not.toHaveBeenCalled();expect(m.reconcile).not.toHaveBeenCalled();
  });
  it("uses verified event metadata only as a lookup, then reconciles from the provider",async()=>{
    expect((await webhookPost(eventRequest(event))).status).toBe(200);
    expect(m.reconcile.mock.calls[0].slice(0,2)).toEqual(["order",{orderId:"order",event:{id:"evt_fixture",type:event.type}}]);
    m.receipt.mockResolvedValueOnce({id:"evt_fixture"});expect((await webhookPost(eventRequest(event))).status).toBe(200);expect(m.reconcile).toHaveBeenCalledOnce();
  });
  it("returns a retryable failure instead of acknowledging an unfulfilled payment",async()=>{
    m.reconcile.mockRejectedValueOnce(Error("fixture outage"));const log=vi.spyOn(console,"error").mockImplementation(()=>{});
    expect((await webhookPost(eventRequest(event))).status).toBe(500);log.mockRestore();
  });
  it("acknowledges unsupported event types and rejects oversized unsigned bodies",async()=>{
    expect((await webhookPost(eventRequest({...event,type:"customer.created"}))).status).toBe(200);expect(m.target).not.toHaveBeenCalled();
    const request=new NextRequest("https://example.test/api/pay/stripe/webhook",{method:"POST",headers:{"stripe-signature":"fixture"},body:"x".repeat(512001)});
    expect((await webhookPost(request)).status).toBe(413);
  });
});
