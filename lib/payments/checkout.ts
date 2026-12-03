import "server-only";
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { publicEnv } from "@/lib/env";
import { ensureCatalog } from "@/lib/payments/catalog";
import { MIN_PRICE_CENTS, stripe } from "@/lib/stripe";
import type { adminClient } from "@/lib/supabase/admin";

type DB = ReturnType<typeof adminClient>;
const WINDOW_S = 10 * 60;

export type CheckoutResult =
  | { kind: "redirect"; url: string }
  | { kind: "owned" | "paused" | "unavailable" | "error" };

/**
 * Start (or reuse) a Checkout Session for one course (PLAN §3.2, §4.3).
 * A double tap within the same 10-minute window gets the same session: the
 * idempotency key is a hash of user+course+price+window (Stripe: no personal
 * data in keys) and expires_at is derived from the window, so the parameters
 * are identical on a repeat.
 */
export async function startCheckout(db: DB, user: { id: string; email: string }, courseId: string, now = Date.now()): Promise<CheckoutResult> {
  const { data: c } = await db.from("courses").select("id, slug, status, price_cents").eq("id", courseId).maybeSingle();
  if (!c || c.status !== "published" || c.price_cents < MIN_PRICE_CENTS) return { kind: "unavailable" };

  const { data: enr } = await db.from("enrollments").select("suspended_at").eq("user_id", user.id).eq("course_id", c.id).is("revoked_at", null).maybeSingle();
  if (enr) return { kind: enr.suspended_at ? "paused" : "owned" };

  const cat = await ensureCatalog(db, c.id);
  const window = Math.floor(now / 1000 / WINDOW_S);
  const key = "jda-checkout-" + createHash("sha256").update(`${user.id}:${c.id}:${cat.priceId}:${window}`).digest("hex").slice(0, 48);
  const site = publicEnv.siteUrl;
  const metadata = { user_id: user.id, course_id: c.id };
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment",
    line_items: [{ price: cat.priceId, quantity: 1 }],
    client_reference_id: user.id,
    metadata,
    payment_intent_data: { metadata }, // lets refunds/disputes be recognised as academy payments
    customer_email: user.email,
    allow_promotion_codes: true,
    allowed_payment_method_types: ["card"], // cards + Apple/Google Pay wallets; no delayed methods
    expires_at: (window + 1) * WINDOW_S + 31 * 60,
    success_url: `${site}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/courses/${c.slug}?checkout=cancelled`,
  };

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe().checkout.sessions.create(params, { idempotencyKey: key });
  } catch (e) {
    const err = e as { type?: string; code?: string };
    if (err.type !== "StripeIdempotencyError" && err.code !== "idempotency_key_in_use" && err.code !== "lock_timeout") throw e;
    await new Promise((r) => setTimeout(r, 1000));
    session = await stripe().checkout.sessions.create(params, { idempotencyKey: key });
  }
  // Note: an idempotent replay returns the response saved at creation (Stripe docs), so a
  // repeat tap reuses the same session URL; a completed one is handled by the enrollment check.
  if (session.status === "complete") return { kind: "redirect", url: `${site}/checkout/success?session_id=${session.id}` };
  if (!session.url) return { kind: "error" };
  return { kind: "redirect", url: session.url };
}
