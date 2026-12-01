"use client";

import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { CompanyDisclosure } from "@/components/company-disclosure";

type Status = {
  id: string; status: "pending" | "paid" | "failed" | "closed"; amountFen: number;
  membershipEndsAt: string | null;
  refundedAmountFen?:number;disputeStatus?:string;checkoutUrl?:string|null;stripe?:boolean;testPayment?:boolean;
};

export function PaymentStatus({ initial, en }: { initial: Status; en: boolean }) {
  const [order,setOrder]=useState(initial);
  const [checking,setChecking]=useState(false);
  const [error,setError]=useState("");
  const check=useCallback(async(method="GET")=>{
    try{const r=await fetch(`/api/pay/orders/${encodeURIComponent(initial.id)}`,{method,cache:"no-store"});
      if(!r.ok)throw Error("unavailable");setOrder(await r.json());}
    catch{setError(en?"Could not refresh payment status. Please retry.":"暂时无法更新付款状态，请重试。");}
  },[initial.id,en]);
  useEffect(()=>{
    if(!initial.stripe)return;
    void check("POST");
    if(initial.status!=="pending")return;
    let tries=0;
    const timer=setInterval(()=>{if(++tries>20){clearInterval(timer);return}void check()},3000);
    return()=>clearInterval(timer);
  },[initial.stripe,initial.status,check]);
  async function refresh(){setChecking(true);setError("");try{await check("POST")}finally{setChecking(false)}}
  const expiry = order.membershipEndsAt
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(order.membershipEndsAt))
    : null;
  const labels = en ? { pending: "Pending", paid: "Paid", failed: "Failed", closed: "Closed" }
    : { pending: "待处理", paid: "已支付", failed: "未完成", closed: "已关闭" };
  const refunded = order.refundedAmountFen ?? 0;
  const fullyRefunded = order.amountFen > 0 && refunded >= order.amountFen;
  const statusLabel = fullyRefunded ? (en ? "Refunded" : "已退款")
    : refunded > 0 ? (en ? "Paid · partially refunded" : "已支付 · 部分退款") : labels[order.status];
  const disputeLabels:Record<string,string>=en?{needs_response:"Response needed",under_review:"Under review",won:"Won",lost:"Lost",warning_needs_response:"Inquiry needs response",warning_under_review:"Inquiry under review",warning_closed:"Inquiry closed"}
    :{needs_response:"待回应",under_review:"审核中",won:"申诉成功",lost:"申诉失败",warning_needs_response:"查询待回应",warning_under_review:"查询审核中",warning_closed:"查询已关闭"};
  return <section className="mx-auto max-w-2xl px-5 py-12">
    <h1 className="text-3xl font-semibold">{en ? "Order" : "订单"}</h1>
    <p className="mt-4 text-lg">{statusLabel}</p>
    {order.testPayment&&<p className="mt-2 text-sm">{en?"Test environment · no real payment":"测试环境 · 非真实付款"}</p>}
    <p className="mt-3 text-sm">¥{order.amountFen / 100}</p>
    {!!order.refundedAmountFen&&<p role="status" className="mt-3 text-sm">{en?`Refund recorded: ¥${order.refundedAmountFen/100}`:`已记录退款：¥${order.refundedAmountFen/100}`}</p>}
    {order.disputeStatus&&order.disputeStatus!=="none"&&<p className="mt-3 text-sm">{en?"Payment dispute status":"支付争议状态"}：{disputeLabels[order.disputeStatus]??(en?"Contact support":"请联系客服")}</p>}
    {fullyRefunded && <p className="mt-3 text-sm">{en ? "Access from this order has ended. Other valid access remains." : "此订单的付费权益已撤销，其他有效权益保留。"}</p>}
    {expiry && !fullyRefunded && <p className="mt-3 text-sm">{en ? `Recorded access expiry: ${expiry} (Beijing time).` : `记录的权益到期时间：${expiry}（北京时间）。`}</p>}
    <p role="status" className="mt-4 text-sm">{order.status==="pending"?(en?"Access is activated only after the server confirms payment. Cancelling checkout does not charge you.":"服务器确认付款后才会开通权益。取消收银台不会扣款。"):(en?"This page shows the payment and access recorded by the server.":"本页显示服务器记录的付款与权益状态。")}</p>
    {order.stripe&&<button type="button" disabled={checking} onClick={refresh} className="btn btn-secondary mt-4">{checking?(en?"Checking…":"正在核对…"):(en?"Refresh payment status":"更新付款状态")}</button>}
    {order.status==="pending"&&order.checkoutUrl&&<a className="btn btn-primary mt-4 ml-3" href={order.checkoutUrl}>{en?"Continue to Stripe":"继续前往 Stripe"}</a>}
    {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    <div className="mt-6"><CompanyDisclosure en={en} /></div>
    <Link href="/account" className="mt-5 inline-block text-sm underline">{en ? "Back to account" : "返回账号设置"}</Link>
  </section>;
}
