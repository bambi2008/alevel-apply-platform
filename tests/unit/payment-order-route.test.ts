import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => ({ auth: vi.fn(), write: vi.fn(), fetch: vi.fn(), find: vi.fn() }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ db: { paymentOrder: { create: m.write, createMany: m.write, update: m.write, findFirst: m.find } } }));
import { POST } from "@/app/api/pay/orders/route";
import { GET, POST as recover } from "@/app/api/pay/orders/[id]/route";
import { PURCHASE_TERMS_VERSION } from "@/lib/payments/config";

function request(body: unknown, origin = "https://example.test") {
  return new NextRequest("https://example.test/api/pay/orders", { method: "POST", headers: {
    origin, "content-type": "application/json",
  }, body: JSON.stringify(body) });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", "https://example.test");
  vi.stubEnv("PAYMENTS_ENABLED", "true");
  vi.stubGlobal("fetch", m.fetch);
  m.auth.mockResolvedValue({ user: { id: "fixture-user", role: "ADMIN" } });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("V5 closed checkout", () => {
  it("requires current, explicit consent even though no order can be created", async () => {
    for (const body of [{ agreed: false, termsVersion: PURCHASE_TERMS_VERSION }, { agreed: true, termsVersion: "old" }, { agreed: true, termsVersion: PURCHASE_TERMS_VERSION, amountFen: 1 }]) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect(m.write).not.toHaveBeenCalled();
    expect(m.fetch).not.toHaveBeenCalled();
  });
  it("stays closed for an administrator despite obsolete enable flags", async () => {
    const response = await POST(request({ agreed: true, termsVersion: PURCHASE_TERMS_VERSION }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "payments_disabled", checkoutEnabled: false });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(m.write).not.toHaveBeenCalled();
    expect(m.fetch).not.toHaveBeenCalled();
  });
  it("keeps authentication and same-origin checks", async () => {
    expect((await POST(request({}, "https://other.test"))).status).toBe(403);
    m.auth.mockResolvedValue(null);
    expect((await POST(request({}))).status).toBe(401);
  });
  it("permits only the owner to read a historical order and disables recovery", async () => {
    const context = { params: Promise.resolve({ id: "record" }) };
    m.find.mockResolvedValue({ id: "record", status: "paid", amountFen: 39900, membershipEndsAt: null });
    const response = await GET(request({}), context);
    expect(response.status).toBe(200);
    expect(m.find).toHaveBeenCalledWith({ where: { id: "record", userId: "fixture-user" } });
    expect(await response.json()).not.toHaveProperty("canRecover");
    expect((await recover(request({}), context)).status).toBe(503);
    m.find.mockResolvedValue(null);
    expect((await GET(request({}), context)).status).toBe(404);
    expect(m.write).not.toHaveBeenCalled();
    expect(m.fetch).not.toHaveBeenCalled();
  });
});
