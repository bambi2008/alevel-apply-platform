import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { seasonPassOffer } from "@/lib/membership/config";
import { PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_HREF } from "@/lib/site-config";
import { PurchaseAgreement } from "@/components/purchase-agreement";
import { CompanyDisclosure } from "@/components/company-disclosure";
import { checkoutEnabled, PURCHASE_TERMS_VERSION } from "@/lib/payments/config";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "en" ? "Plans | QiaoShen" : "套餐说明 | 桥申" };
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const en = locale === "en";
  const offer = seasonPassOffer();
  const enabled=checkoutEnabled();
  return <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
    <h1 className="text-3xl font-semibold">{en ? "Plans" : "套餐说明"}</h1>
    <p role="status" className="mt-4 border-l-2 border-black/40 pl-4 text-sm">
      {enabled?(en?"Secure checkout with Stripe. One-time payment.":"通过 Stripe 安全付款，一次性购买。"):(en ? "Payments are not enabled. Purchases are currently unavailable." : "支付尚未开通，暂不可购买。")}
    </p>
    <p className="mt-4 max-w-3xl text-sm leading-7 text-neutral-600">
      {en ? "A practice tool for high-school A Level students, with A Level, competitions, university admissions test and personal statement practice. Interviews are in development." : "面向高中阶段（A Level）学生的练习工具，覆盖 A Level、竞赛、大学入学考试与文书练习。面试功能开发中。"}
    </p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <section className="flex flex-col border border-black/20 bg-white/40 p-5">
        <h2 className="text-lg font-semibold">{en ? "7-day Full Trial" : "7 天完整体验"}</h2>
        <p className="mt-4 text-3xl font-semibold">¥0</p>
        <p className="mt-1 text-sm text-neutral-600">{en ? "7 × 24 hours from registration" : "注册时刻起 7×24 小时"}</p>
        <p className="mt-5 flex-1 text-sm leading-7 text-neutral-600">
          {en ? "Each new account receives one trial automatically, with no payment method required. Re-registering with the same email does not grant another trial. At expiry, we will ask whether you want an Exam Season Pass. Without one, you cannot start new practice; saved history remains readable." : "每个新注册账号自动获得一次体验，不绑定付款方式。同一邮箱注销后重新注册不能再次领取。到期后询问是否购买考季卡；不买则不能开始新练习，仍可查看历史记录。"}
        </p>
        <button type="button" disabled className="btn btn-secondary mt-5">{en ? "Separate trial claims are not available" : "体验无需单独领取"}</button>
      </section>
      <section className="border border-black/20 bg-white/40 p-5">
        <h2 className="text-lg font-semibold">{en ? "Exam Season Pass" : "考季卡"}</h2>
        <p className="mt-4 text-3xl font-semibold">¥{offer.priceFen / 100}</p>
        <p className="mt-1 text-sm text-neutral-600">{en ? `${offer.months} calendar months · ${offer.currency}` : `${offer.months} 个自然月 · ${offer.currency}`}</p>
        <p className="mt-5 text-sm leading-7">{en ? "One-time payment for site-wide practice. No automatic renewal." : "一次性付费，覆盖全站练习，不自动续费。"}</p>
        <p className="mt-4 text-sm font-semibold leading-7">
          {en ? "The Exam Season Pass is a digital service. Purchases are non-refundable. There is no automatic debit. We will remind you before expiry, and you can choose whether to renew." : "考季卡为数字服务，售出后不退款。不会自动扣款；到期前我们会提醒你，你可以自己选择是否续费。"}
        </p>
        <p className="mt-2 text-xs leading-6 text-neutral-600">{en ? "Applicable statutory rights and remedies for unavailable services remain in effect." : "适用法律另有规定或服务无法提供的情形按适用规则处理。"}</p>
        <PurchaseAgreement en={en} enabled={enabled} termsVersion={PURCHASE_TERMS_VERSION} />
      </section>
    </div>
    <section className="mt-9 border-t border-black/20 pt-5 text-sm leading-7 text-neutral-600">
      <CompanyDisclosure en={en} />
      <h2 className="font-semibold text-neutral-900">{en ? "AI practice feedback" : "AI 练习反馈"}</h2>
      <p>{en ? "AI feedback is for practice only and is not human or official marking. Only when you actively use an enabled AI feature and separately consent is submitted work sent to DeepSeek. No score, admission, award or interview outcome is guaranteed." : "AI 反馈仅供练习参考，不是人工或官方评分。仅当功能启用、你主动使用且单独同意后，提交的作答才会发送给 DeepSeek。不承诺分数、录取、获奖或面试通过。"}</p>
      <p>{en ? "When AI is enabled, trial and pass holders share the same daily limits, resetting at midnight Beijing time. Failed calls do not use an allowance." : "AI 启用时，体验和考季卡的每日额度相同，北京时间零点重置，调用失败不计次数。"}</p>
      <p>{en ? "Contact " : "联系邮箱 "}<a className="inline-flex min-h-11 items-center underline" href={PUBLIC_CONTACT_HREF}>{PUBLIC_CONTACT_EMAIL}</a></p>
    </section>
  </div>;
}
