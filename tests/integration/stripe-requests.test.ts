/**
 * Our real Stripe request code (catalog sync, checkout, refunds, reconcile
 * listing) against stripe-mock, which validates every request against Stripe's
 * OpenAPI spec for the current API version. Skipped when stripe-mock isn't
 * running: docker run -d -p 12111:12111 stripe/stripe-mock:latest
 */
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.loadEnvFile(".env.local");

const MOCK = "http://127.0.0.1:12111";
const up = await fetch(MOCK, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false);

const mockClient = new Stripe("sk_test_mock", { host: "127.0.0.1", port: 12111, protocol: "http", maxNetworkRetries: 0 });
vi.mock("@/lib/stripe", async (orig) => ({
  ...(await orig<typeof import("@/lib/stripe")>()),
  stripe: () => mockClient,
  accountId: async () => "acct_mock",
  keyLivemode: () => false,
  stripeConfigured: () => true,
}));

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
let courseId = "";
let userId = "";

describe.skipIf(!up)("Stripe requests validate against the current API spec (stripe-mock)", () => {
  beforeAll(async () => {
    const { data: c } = await db.from("courses").select("id").eq("slug", "shepherd-king").single();
    courseId = c!.id;
    const { data: u } = await db.auth.admin.createUser({ email: `itest-mock-${Date.now()}@example.com`, email_confirm: true });
    userId = u.user!.id;
  });
  afterAll(async () => {
    await db.from("stripe_catalog").delete().eq("stripe_account_id", "acct_mock");
    if (userId) await db.auth.admin.deleteUser(userId);
  });

  it("creates the Product+Price, then a new Price on a price change", async () => {
    const { ensureCatalog, syncProductDetails } = await import("@/lib/payments/catalog");
    const first = await ensureCatalog(db as never, courseId);
    expect(first.productId).toMatch(/^prod_/);
    expect(first.priceId).toMatch(/^price_/);
    // Simulate a stored older price so the "price change" path runs.
    await db.from("stripe_catalog").update({ unit_amount: 1 }).eq("stripe_account_id", "acct_mock");
    const second = await ensureCatalog(db as never, courseId);
    expect(second.priceId).toMatch(/^price_/);
    await syncProductDetails(db as never, courseId);
  });

  it("creates a Checkout Session with our exact parameters", async () => {
    const { startCheckout } = await import("@/lib/payments/checkout");
    const spy = vi.spyOn(mockClient.checkout.sessions, "create");
    const r = await startCheckout(db as never, { id: userId, email: "student@example.com" }, courseId);
    expect(r.kind).toBe("redirect");
    const [params, opts] = spy.mock.calls[0]! as [Stripe.Checkout.SessionCreateParams, Stripe.RequestOptions | undefined];
    expect(params).toMatchObject({ mode: "payment", allowed_payment_method_types: ["card"], allow_promotion_codes: true, client_reference_id: userId, metadata: { user_id: userId, course_id: courseId }, payment_intent_data: { metadata: { course_id: courseId } } });
    const now = Math.floor(Date.now() / 1000);
    expect(params.expires_at! - now).toBeGreaterThanOrEqual(30 * 60);
    expect(params.expires_at! - now).toBeLessThanOrEqual(24 * 3600);
    expect(opts?.idempotencyKey).toMatch(/^jda-checkout-[0-9a-f]{48}$/);
    expect(opts!.idempotencyKey).not.toContain(userId); // no personal identifiers in keys
  });

  it("same 10-minute window → same idempotency key and same expires_at", async () => {
    const { startCheckout } = await import("@/lib/payments/checkout");
    const spy = vi.spyOn(mockClient.checkout.sessions, "create");
    spy.mockClear();
    const t = Math.floor(Date.now() / 600_000) * 600_000 + 1000;
    await startCheckout(db as never, { id: userId, email: "s@example.com" }, courseId, t);
    await startCheckout(db as never, { id: userId, email: "s@example.com" }, courseId, t + 500_000);
    const [a, b] = spy.mock.calls;
    expect(a![1]!.idempotencyKey).toBe(b![1]!.idempotencyKey);
    expect(a![0]!.expires_at).toBe(b![0]!.expires_at);
  });

  it("the webhook's re-fetches, refunds and reconcile listings are valid requests", async () => {
    const { stripeReads } = await import("@/lib/payments/webhook");
    const reads = stripeReads(mockClient);
    expect((await reads.retrieveSession("cs_test_1")).object).toBe("checkout.session");
    await reads.retrieveCharge("ch_1");
    await reads.retrievePaymentIntent("pi_1");
    await reads.retrieveDispute("dp_1");
    await reads.retrievePromotionCode("promo_1");
    await mockClient.refunds.create({ payment_intent: "pi_1", amount: 500 }, { idempotencyKey: "jda-refund-test" });
    const since = Math.floor(Date.now() / 1000) - 7 * 86400;
    for await (const s of mockClient.checkout.sessions.list({ created: { gte: since }, status: "complete", limit: 100 })) { void s; break; }
    for await (const r of mockClient.refunds.list({ created: { gte: since }, limit: 100 })) { void r; break; }
    for await (const d of mockClient.disputes.list({ created: { gte: since }, limit: 100 })) { void d; break; }
    await mockClient.accounts.retrieveCurrent();
  });

  it("promotion-code lookup by code (conference setting)", async () => {
    const { checkPromotionCode } = await import("@/lib/payments/promo");
    const r = await checkPromotionCode("CONFERENCE26", mockClient);
    // stripe-mock returns fixture data; the request itself (code filter + expand) must validate.
    expect(["ok", "not_found"]).toContain(r.status);
  });
});
