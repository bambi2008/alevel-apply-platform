import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ useRouter:()=>({push:vi.fn()}), Link: ({ href, children, ...props }: { href: string; children: import("react").ReactNode }) => createElement("a", { href, ...props }, children) }));
import PricingPage from "../../app/[locale]/pricing/page";
import PurchasePage from "../../app/[locale]/purchase/page";
import PurchaseNoticePage from "../../app/[locale]/purchase/notice/page";
import AboutPage, { metadata } from "../../app/[locale]/about/page";
import { PUBLIC_OPERATOR_NAME, PUBLIC_OPERATOR_NAME_EN } from "../../lib/site-config";

afterEach(() => vi.unstubAllEnvs());
describe("V5 bilingual review pages", () => {
  it.each(["zh-CN", "en"])("%s keeps the configured offer, company and closed checkout consistent", async locale => {
    vi.stubEnv("SEASON_PASS_PRICE_FEN", "49900");
    vi.stubEnv("SEASON_PASS_MONTHS", "4");
    const params = Promise.resolve({ locale });
    const pages = await Promise.all([PricingPage({ params }), PurchasePage({ params }), PurchaseNoticePage({ params }), AboutPage({ params })]);
    for (const page of pages) {
      const html = renderToStaticMarkup(page);
      expect(html).toContain(locale === "en" ? PUBLIC_OPERATOR_NAME_EN : PUBLIC_OPERATOR_NAME);
      expect(html).toContain("499");
      expect(html).not.toMatch(/¥399|¥799|年卡|个人运营者|茅勤/);
    }
    for (const page of pages.slice(0, 2)) {
      const html = renderToStaticMarkup(page);
      expect(html).toMatch(/<input[^>]*type="checkbox"/);
      expect(html).not.toMatch(/<input[^>]*checked/);
      expect(html).toMatch(/<button[^>]*disabled/);
      expect(html).toContain(locale === "en" ? "Payments are not enabled" : "支付尚未开通，暂不可购买。");
      expect(html).toContain(locale === "en" ? "non-refundable" : "售出后不退款");
      expect(html).toContain(locale === "en" ? "no automatic debit" : "不会自动扣款");
      expect(html).not.toMatch(/type="(?:tel|number)"|二维码|qrcode|mianbaoduo/i);
    }
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
