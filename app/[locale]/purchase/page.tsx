import { seasonPassOffer } from "@/lib/membership/config";
import { PurchaseAgreement } from "@/components/purchase-agreement";
import { CompanyDisclosure } from "@/components/company-disclosure";
import { checkoutEnabled, PURCHASE_TERMS_VERSION } from "@/lib/payments/config";

export default async function PurchasePage({ params }: { params: Promise<{ locale: string }> }) {
  const en = (await params).locale === "en";
  const offer = seasonPassOffer();
  return <section className="mx-auto max-w-3xl px-5 py-12">
    <h1 className="text-3xl font-semibold">{en ? "Exam Season Pass" : "考季卡"}</h1>
    <p role="status" className="mt-4 text-sm">{checkoutEnabled()?(en?"Secure checkout with Stripe. One-time payment.":"通过 Stripe 安全付款，一次性购买。"):(en ? "Payments are not enabled. Purchases are currently unavailable." : "支付尚未开通，暂不可购买。")}</p>
    <p className="mt-5 text-lg">{en ? `${offer.months} calendar months · ¥${offer.priceFen / 100} · ${offer.currency}` : `${offer.months} 个自然月 · ¥${offer.priceFen / 100} · ${offer.currency}`}</p>
    <p className="mt-4 text-sm leading-7">{en ? "One-time access to site-wide practice for high-school A Level students. Interviews are in development." : "面向高中阶段（A Level）学生，一次性付费覆盖全站练习。面试功能开发中。"}</p>
    <p className="mt-5 border border-black/20 bg-white/50 p-4 text-sm font-semibold leading-7">
      {en ? "The Exam Season Pass is a digital service. Purchases are non-refundable. There is no automatic debit. We will remind you before expiry, and you can choose whether to renew." : "考季卡为数字服务，售出后不退款。不会自动扣款；到期前我们会提醒你，你可以自己选择是否续费。"}
    </p>
    <p className="mt-2 text-xs leading-6 text-neutral-600">{en ? "Applicable statutory rights and remedies for unavailable services remain in effect." : "适用法律另有规定或服务无法提供的情形按适用规则处理。"}</p>
    <PurchaseAgreement en={en} enabled={checkoutEnabled()} termsVersion={PURCHASE_TERMS_VERSION} />
    <div className="mt-8 border-t border-black/20 pt-5"><CompanyDisclosure en={en} /></div>
  </section>;
}
