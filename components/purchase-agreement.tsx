"use client";

import { useId, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";

export function PurchaseAgreement({ en, enabled=false, termsVersion="" }: { en: boolean; enabled?:boolean; termsVersion?:string }) {
  const [agreed, setAgreed] = useState(false);
  const [dataConsent,setDataConsent]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const requestId=useRef<string|null>(null);
  const router=useRouter();
  const id = useId();
  async function purchase(){
    if(!enabled||!agreed||!dataConsent||pending)return;
    setPending(true);setError("");
    try {
      requestId.current??=crypto.randomUUID();
      const response=await fetch("/api/pay/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({agreed:true,paymentDataConsent:true,termsVersion,requestId:requestId.current,locale:en?"en":"zh-CN"})});
      const data=await response.json();
      if(response.status===401){router.push("/login?next=purchase");return;}
      if(!response.ok)throw Error("unavailable");
      if(data.checkoutUrl){const url=new URL(data.checkoutUrl);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("invalid destination");window.location.assign(url.href);}
      else if(typeof data.orderId==="string")router.push(`/purchase/orders/${encodeURIComponent(data.orderId)}`);
      else throw Error("missing destination");
    }catch{setError(en?"Payment could not be started. Please retry or contact hello@drforest.ai.":"暂时无法发起支付，请重试或联系 hello@drforest.ai。");}
    finally{setPending(false)}
  }
  return <div className="mt-5 space-y-4">
    <label htmlFor={id} className="flex min-h-11 items-start gap-3 text-sm leading-7">
      <input id={id} className="mt-2" type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} />
      <span>{en ? "I have read and agree to the " : "我已阅读并同意"}
        <Link href="/purchase/notice" className="underline">{en ? "Purchase Terms" : "《购买须知》"}</Link>
        {en ? " and " : "和"}<Link href="/terms" className="underline">{en ? "Terms of Service" : "《用户协议》"}</Link>{en ? "." : "。"}
      </span>
    </label>
    {enabled&&<label className="flex min-h-11 items-start gap-3 text-sm leading-7">
      <input className="mt-2" type="checkbox" checked={dataConsent} onChange={event=>setDataConsent(event.target.checked)}/>
      <span>{en?"I agree to send my email and order details to Stripe to process this payment. ":"我同意为本次付款将邮箱与订单信息发送给 Stripe。"}<Link href="/privacy" className="underline">{en?"Privacy policy":"隐私政策"}</Link></span>
    </label>}
    <button type="button" disabled={!enabled||!agreed||!dataConsent||pending} onClick={purchase} aria-describedby={`${id}-status`} className="btn btn-secondary">
      {enabled?(pending?(en?"Opening checkout…":"正在打开收银台…"):(en?"Continue to Stripe":"前往 Stripe 付款")):(en ? "Purchases are not yet available" : "购买暂未开放")}
    </button>
    <p id={`${id}-status`} className="text-sm text-neutral-600">
      {enabled?(en?"One-time payment. No automatic renewal.":"一次性付款，不自动续费。"):(en ? "Payments are not enabled. Purchases are currently unavailable." : "支付尚未开通，暂不可购买。")}
    </p>
    {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
  </div>;
}
