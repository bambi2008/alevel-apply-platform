import type { Metadata } from "next";
import { StaticProse } from "@/components/static-prose";
import narrative from "@/data/public-copy/about-v5.json";
import { seasonPassOffer } from "@/lib/membership/config";
import { CompanyDisclosure } from "@/components/company-disclosure";

// Exact supplied v5 narrative. Keep the price-review draft out of search indexes.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const en = locale === "en";
  const offer = seasonPassOffer();
  const text = en
    ? narrative.en.replace("¥399 for 3 months", `¥${offer.priceFen / 100} for ${offer.months} calendar months`)
    : narrative.zhCN.replace("3 个月 ¥399", `${offer.months} 个月 ¥${offer.priceFen / 100}`);
  return <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16"><StaticProse text={text} /><div className="mt-8 border-t border-black/20 pt-5"><CompanyDisclosure en={en} /></div></main>;
}
