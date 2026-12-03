/**
 * Stripe webhook logic against the LOCAL database (real RPCs, triggers, RLS-free
 * service client) with fake Stripe reads. Covers PLAN §3.3/§3.4 cases.
 * Run: npm run test:integration (needs `supabase start`).
 */
import { createClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import type { Database } from "@/lib/database.types";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.loadEnvFile(".env.local");

const { applyDispute, applyRefund, fulfillSession, handleEvent, RetryLater } = await import("@/lib/payments/webhook");
type Reads = import("@/lib/payments/webhook").StripeReads;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error("integration tests run against the local stack only");
const raw = createClient<Database>(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const db = raw as unknown as Parameters<typeof fulfillSession>[0];

const ctx = { accountId: "acct_itest", livemode: false };
const PRODUCT = "prod_itest", PRICE = "price_itest";
let courseId = "";
const users: string[] = [];

// ---- fake Stripe ------------------------------------------------------------
const sessions = new Map<string, Stripe.Checkout.Session>();
const charges = new Map<string, Stripe.Charge>();
const intents = new Map<string, Stripe.PaymentIntent>();
const disputes = new Map<string, Stripe.Dispute>();
const reads: Reads = {
  retrieveSession: async (id) => sessions.get(id)!,
  retrieveCharge: async (id) => charges.get(id)!,
  retrievePaymentIntent: async (id) => intents.get(id)!,
  retrieveDispute: async (id) => disputes.get(id)!,
  retrievePromotionCode: async (id) => ({ id, code: "CONF2026" }) as Stripe.PromotionCode,
};
let n = 0;
function paidSession(userId: string, o: Partial<{ price: string; product: string; amount: number; academy: boolean; promo: boolean; status: Stripe.Checkout.Session.PaymentStatus }> = {}) {
  n += 1;
  const id = `cs_test_itest_${Date.now()}_${n}`, pi = `pi_itest_${Date.now()}_${n}`, ch = `ch_itest_${Date.now()}_${n}`;
  const amount = o.amount ?? 4900;
  const meta = o.academy === false ? {} : { user_id: userId, course_id: courseId };
  sessions.set(id, {
    id, object: "checkout.session", mode: "payment", livemode: false, payment_status: o.status ?? "paid", status: "complete",
    metadata: meta, client_reference_id: o.academy === false ? null : userId, payment_intent: pi, currency: "usd",
    amount_subtotal: amount, amount_total: o.promo ? amount - 1000 : amount, total_details: { amount_discount: o.promo ? 1000 : 0, amount_shipping: 0, amount_tax: 0 },
    discounts: o.promo ? [{ coupon: "co_1", promotion_code: "promo_1" }] : [],
    line_items: { object: "list", has_more: false, url: "", data: [{ quantity: 1, price: { id: o.price ?? PRICE, product: o.product ?? PRODUCT } }] },
  } as unknown as Stripe.Checkout.Session);
  intents.set(pi, { id: pi, metadata: meta } as unknown as Stripe.PaymentIntent);
  charges.set(ch, { id: ch, payment_intent: pi, amount: amount, amount_refunded: 0 } as unknown as Stripe.Charge);
  return { id, pi, ch };
}
async function newStudent(tag: string) {
  const { data, error } = await raw.auth.admin.createUser({ email: `itest-${tag}-${Date.now()}-${n++}@example.com`, email_confirm: true });
  if (error) throw error;
  users.push(data.user!.id);
  return data.user!.id;
}
async function enrollment(userId: string) {
  const { data } = await raw.from("enrollments").select("id, source, revoked_at, revoked_reason, suspended_at").eq("user_id", userId).eq("course_id", courseId).order("created_at");
  return data ?? [];
}
const order = async (sessionId: string) => (await raw.from("orders").select("*").eq("stripe_checkout_session_id", sessionId).single()).data as unknown as Record<string, unknown>;

beforeAll(async () => {
  const { data: c } = await raw.from("courses").select("id").eq("slug", "shepherd-king").single();
  courseId = c!.id;
  await raw.from("stripe_catalog").upsert({ course_id: courseId, stripe_account_id: ctx.accountId, livemode: false, stripe_product_id: PRODUCT, stripe_price_id: PRICE, unit_amount: 4900, currency: "usd" });
});
afterAll(async () => {
  for (const u of users) {
    const { data: os } = await raw.from("orders").select("id").eq("user_id", u);
    await raw.from("enrollments").delete().eq("user_id", u);
    if (os?.length) await raw.from("orders").delete().in("id", os.map((o) => o.id));
    await raw.from("email_outbox").delete().eq("user_id", u);
    await raw.auth.admin.deleteUser(u);
  }
  await raw.from("stripe_catalog").delete().eq("stripe_account_id", ctx.accountId);
});

describe("checkout fulfillment", () => {
  it("records a paid session once and grants access; replays are no-ops", async () => {
    const u = await newStudent("paid");
    const s = paidSession(u, { promo: true });
    expect(await fulfillSession(db, reads, s.id, ctx)).toBe("fulfilled");
    expect(await fulfillSession(db, reads, s.id, ctx)).toBe("already_recorded");
    const [a, b] = await Promise.all([fulfillSession(db, reads, s.id, ctx), fulfillSession(db, reads, s.id, ctx)]);
    expect([a, b]).toEqual(["already_recorded", "already_recorded"]);
    const o = await order(s.id);
    expect(o).toMatchObject({ amount_subtotal_cents: 4900, amount_discount_cents: 1000, amount_total_cents: 3900, promotion_code: "CONF2026", needs_review: false, status: "paid" });
    const e = await enrollment(u);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ source: "coupon", revoked_at: null }); // promotion code used
    const { count } = await raw.from("email_outbox").select("id", { count: "exact", head: true }).eq("user_id", u).eq("kind", "purchase_receipt");
    expect(count).toBe(1);
  });

  it("ignores sessions that aren't academy purchases and unpaid sessions", async () => {
    const u = await newStudent("other");
    expect(await fulfillSession(db, reads, paidSession(u, { academy: false }).id, ctx)).toBe("not_academy");
    expect(await fulfillSession(db, reads, paidSession(u, { status: "unpaid" }).id, ctx)).toBe("unpaid");
    expect(await enrollment(u)).toHaveLength(0);
  });

  it("fulfils but flags an old Price of the same Product, and an unknown Product", async () => {
    const u1 = await newStudent("oldprice");
    const s1 = paidSession(u1, { price: "price_old", amount: 3900 });
    expect(await fulfillSession(db, reads, s1.id, ctx)).toBe("fulfilled");
    expect(await order(s1.id)).toMatchObject({ needs_review: true, review_reason: "price_mismatch" });
    expect((await enrollment(u1))[0]).toMatchObject({ revoked_at: null });

    const u2 = await newStudent("product");
    const s2 = paidSession(u2, { product: "prod_someone_else" });
    await fulfillSession(db, reads, s2.id, ctx);
    expect(await order(s2.id)).toMatchObject({ needs_review: true, review_reason: "product_mismatch" });
  });

  it("a purchase replaces a complimentary grant; a second purchase is flagged already_enrolled", async () => {
    const u = await newStudent("comp");
    await raw.from("enrollments").insert({ user_id: u, course_id: courseId, source: "complimentary" });
    const s1 = paidSession(u);
    await fulfillSession(db, reads, s1.id, ctx);
    const e = await enrollment(u);
    expect(e.find((x) => x.source === "complimentary")).toMatchObject({ revoked_reason: "superseded" });
    expect(e.filter((x) => !x.revoked_at)).toHaveLength(1);
    const s2 = paidSession(u);
    await fulfillSession(db, reads, s2.id, ctx);
    expect(await order(s2.id)).toMatchObject({ needs_review: true, review_reason: "already_enrolled" });
    expect((await enrollment(u)).filter((x) => !x.revoked_at)).toHaveLength(1);
  });
});

describe("refunds and disputes", () => {
  it("partial keeps access, full revokes, a reversed refund restores", async () => {
    const u = await newStudent("refund");
    const s = paidSession(u);
    await fulfillSession(db, reads, s.id, ctx);
    const ch = charges.get(s.ch)!;
    ch.amount_refunded = 1000;
    expect(await applyRefund(db, reads, s.ch)).toBe("refund_applied");
    expect(await order(s.id)).toMatchObject({ status: "partially_refunded" });
    expect((await enrollment(u)).filter((x) => !x.revoked_at)).toHaveLength(1);
    ch.amount_refunded = 4900;
    // charge.refund.updated carries a Refund object: routed via its charge
    await handleEvent(db, reads, { id: "evt_1", type: "charge.refund.updated", data: { object: { id: "re_1", object: "refund", charge: s.ch } } } as unknown as Stripe.Event, ctx);
    expect(await order(s.id)).toMatchObject({ status: "refunded" });
    expect((await enrollment(u))[0]).toMatchObject({ revoked_reason: "refund" });
    ch.amount_refunded = 0;
    await applyRefund(db, reads, s.ch);
    expect(await order(s.id)).toMatchObject({ status: "paid" });
    expect((await enrollment(u)).filter((x) => !x.revoked_at)).toHaveLength(1);
  });

  it("a refund that arrives before its order: retry for academy payments, ignore others", async () => {
    const u = await newStudent("early");
    const s = paidSession(u);
    await expect(applyRefund(db, reads, s.ch)).rejects.toBeInstanceOf(RetryLater);
    const other = paidSession(u, { academy: false });
    expect(await applyRefund(db, reads, other.ch)).toBe("not_academy");
  });

  it("disputes suspend, a win restores, a loss revokes; unknown statuses raise", async () => {
    const u = await newStudent("dispute");
    const s = paidSession(u);
    await fulfillSession(db, reads, s.id, ctx);
    const d = { id: `dp_itest_${Date.now()}`, payment_intent: s.pi, status: "needs_response" } as unknown as Stripe.Dispute;
    disputes.set(d.id, d);
    expect(await applyDispute(db, reads, d.id)).toBe("dispute_applied");
    expect((await enrollment(u))[0]!.suspended_at).not.toBeNull();
    (d as { status: string }).status = "won";
    await applyDispute(db, reads, d.id);
    expect((await enrollment(u))[0]).toMatchObject({ suspended_at: null, revoked_at: null });
    (d as { status: string }).status = "lost";
    await applyDispute(db, reads, d.id);
    expect((await enrollment(u))[0]).toMatchObject({ revoked_reason: "dispute_lost" });
    (d as { status: string }).status = "some_new_status";
    await expect(applyDispute(db, reads, d.id)).rejects.toBeTruthy();
  });
});
