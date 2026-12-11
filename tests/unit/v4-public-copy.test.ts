import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import narrative from "../../data/public-copy/about-v5.json";
import { StaticProse } from "../../components/static-prose";
import { seasonPassOffer } from "../../lib/membership/config";

describe("owner-supplied public prose", () => {
  it("renders both narratives with the v6 affordability wording and no review markers", () => {
    const zh = renderToStaticMarkup(createElement(StaticProse, { text: narrative.zhCN }));
    const en = renderToStaticMarkup(createElement(StaticProse, { text: narrative.en }));
    expect(zh).toContain("我是一名父亲，清华毕业");
    expect(zh).toContain("考季卡 3 个月 ¥399，希望这个价格是普通家庭能负担的。");
    expect(en).toContain("the Exam Season Pass is ¥399 for 3 months — a price we hope ordinary families can afford.");
    expect(zh).not.toContain("【请 Jose 确认措辞】");
    expect(en).not.toContain("[Jose to confirm wording]");
    expect(en).not.toMatch(/[\u3400-\u9fff]/u);
    for (const html of [zh, en]) {
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain('href="mailto:hello@drforest.ai"');
    }
  });
  it("treats document HTML and arbitrary links as text", () => {
    const html = renderToStaticMarkup(createElement(StaticProse, { text: '### Title\n\n<script>alert(1)</script> [link](javascript:alert(1)) **bold**' }));
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<strong>bold</strong>");
  });
  it("uses integer-fen server offers and rejects malformed price or duration settings", () => {
    expect(seasonPassOffer({})).toEqual({ priceFen: 39900, months: 3, currency: "CNY" });
    expect(seasonPassOffer({ SEASON_PASS_PRICE_FEN: "49900", SEASON_PASS_MONTHS: "4" })).toEqual({ priceFen: 49900, months: 4, currency: "CNY" });
    expect(() => seasonPassOffer({ SEASON_PASS_CURRENCY: "USD" })).toThrow("SEASON_PASS_CURRENCY");
    for (const value of ["", "0", "-1", "399.00", "NaN", "1e4"]) expect(() => seasonPassOffer({ SEASON_PASS_PRICE_FEN: value })).toThrow();
    expect(() => seasonPassOffer({ SEASON_PASS_MONTHS: "37" })).toThrow();
  });
});
