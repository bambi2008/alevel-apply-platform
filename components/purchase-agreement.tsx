"use client";

import { useId, useState } from "react";
import { Link } from "@/i18n/navigation";

/** Agreement UI is prepared for review; it cannot initiate a payment. */
export function PurchaseAgreement({ en }: { en: boolean }) {
  const [agreed, setAgreed] = useState(false);
  const id = useId();
  return <div className="mt-5 space-y-4">
    <label htmlFor={id} className="flex min-h-11 items-start gap-3 text-sm leading-7">
      <input id={id} className="mt-2" type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} />
      <span>{en ? "I have read and agree to the " : "我已阅读并同意"}
        <Link href="/purchase/notice" className="underline">{en ? "Purchase Terms" : "《购买须知》"}</Link>
        {en ? " and " : "和"}<Link href="/terms" className="underline">{en ? "Terms of Service" : "《用户协议》"}</Link>{en ? "." : "。"}
      </span>
    </label>
    <button type="button" disabled aria-describedby={`${id}-status`} className="btn btn-secondary">
      {en ? "Purchases are not yet available" : "购买暂未开放"}
    </button>
    <p id={`${id}-status`} className="text-sm text-neutral-600">
      {en ? "Payments are not enabled. Purchases are currently unavailable." : "支付尚未开通，暂不可购买。"}
    </p>
  </div>;
}
