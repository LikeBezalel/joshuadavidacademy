import "server-only";
import type Stripe from "stripe";
import type { adminClient } from "@/lib/supabase/admin";

type DB = ReturnType<typeof adminClient>;

/** The few Stripe calls the handler makes, so tests can supply fakes. */
export type StripeReads = {
  retrieveSession(id: string): Promise<Stripe.Checkout.Session>;
  retrieveCharge(id: string): Promise<Stripe.Charge>;
  retrievePaymentIntent(id: string): Promise<Stripe.PaymentIntent>;
  retrieveDispute(id: string): Promise<Stripe.Dispute>;
  retrievePromotionCode(id: string): Promise<Stripe.PromotionCode>;
};

export function stripeReads(s: Stripe): StripeReads {
  return {
    retrieveSession: (id) => s.checkout.sessions.retrieve(id, { expand: ["line_items"] }),
    retrieveCharge: (id) => s.charges.retrieve(id),
    retrievePaymentIntent: (id) => s.paymentIntents.retrieve(id),
    retrieveDispute: (id) => s.disputes.retrieve(id),
    retrievePromotionCode: (id) => s.promotionCodes.retrieve(id),
  };
}

/** Thrown to make the webhook answer 500 so Stripe retries (up to 3 days). */
export class RetryLater extends Error {}

export type Outcome =
  | "fulfilled" | "already_recorded" | "unpaid" | "not_academy" | "ignored"
  | "refund_applied" | "dispute_applied" | "dispute_ignored_other_open";

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

/**
 * Fulfil one Checkout Session, re-fetched from Stripe (never trusting the
 * event body). Idempotent and safe to run concurrently: the database function
 * records each session once and serialises per student+course.
 * Sessions that aren't academy purchases (no course metadata — e.g. other
 * payments on the ministry's Stripe account) are ignored.
 */
export async function fulfillSession(db: DB, s: StripeReads, sessionId: string, ctx: { accountId: string; livemode: boolean }): Promise<Outcome> {
  const session = await s.retrieveSession(sessionId);
  const courseId = session.metadata?.course_id;
  const userId = session.metadata?.user_id ?? session.client_reference_id;
  if (!courseId || !userId) return "not_academy";
  if (session.mode !== "payment") return "not_academy";
  if (session.payment_status === "unpaid") return "unpaid";

  const item = session.line_items?.data[0];
  const price = item?.price;
  const productId = idOf(price?.product as string | Stripe.Product | null | undefined);

  // Identity: course metadata + the course's Product (never replaced). Price
  // or amount differences are flagged for review, never refused (money moved).
  const { data: cats } = await db.from("stripe_catalog").select("stripe_product_id, stripe_price_id, unit_amount, currency").eq("course_id", courseId).eq("stripe_account_id", ctx.accountId).eq("livemode", ctx.livemode);
  const cat = cats?.[0];
  let review: string | null = null;
  if (!cat || cat.stripe_product_id !== productId) review = "product_mismatch";
  else if (price?.id !== cat.stripe_price_id || session.amount_subtotal !== cat.unit_amount || session.currency !== cat.currency || (session.line_items?.data.length ?? 0) !== 1 || item?.quantity !== 1) review = "price_mismatch";

  let promo: string | null = null;
  const promoId = idOf(session.discounts?.[0]?.promotion_code as string | Stripe.PromotionCode | null | undefined);
  if (promoId) promo = (await s.retrievePromotionCode(promoId).catch(() => null))?.code ?? promoId;

  const { data, error } = await db.rpc("fulfill_checkout_session", {
    p_session_id: session.id,
    p_payment_intent_id: idOf(session.payment_intent as string | Stripe.PaymentIntent | null) as string,
    p_user_id: userId,
    p_course_id: courseId,
    p_currency: session.currency ?? "usd",
    p_subtotal_cents: session.amount_subtotal ?? 0,
    p_discount_cents: session.total_details?.amount_discount ?? 0,
    p_total_cents: session.amount_total ?? 0,
    p_promotion_code: promo as string,
    p_stripe_account_id: ctx.accountId,
    p_livemode: session.livemode,
    p_review_reason: review as string,
  });
  if (error) throw error;
  return data?.[0]?.created ? "fulfilled" : "already_recorded";
}

/** Is this PaymentIntent an academy purchase? (metadata set at checkout) */
async function isAcademyPayment(s: StripeReads, paymentIntentId: string | null): Promise<boolean> {
  if (!paymentIntentId) return false;
  const pi = await s.retrievePaymentIntent(paymentIntentId);
  return !!pi.metadata?.course_id;
}

/** Re-apply a charge's current refund state (handles partial, full and reversed refunds). */
export async function applyRefund(db: DB, s: StripeReads, chargeId: string): Promise<Outcome> {
  const charge = await s.retrieveCharge(chargeId);
  const pi = idOf(charge.payment_intent as string | Stripe.PaymentIntent | null);
  if (!pi) return "not_academy";
  const { data, error } = await db.rpc("apply_refund_state", { p_payment_intent_id: pi, p_amount_refunded_cents: charge.amount_refunded });
  if (error) throw error;
  if (data === "order_not_found") {
    if (await isAcademyPayment(s, pi)) throw new RetryLater("order_not_found"); // order not recorded yet
    return "not_academy";
  }
  return "refund_applied";
}

export async function applyDispute(db: DB, s: StripeReads, disputeId: string): Promise<Outcome> {
  const d = await s.retrieveDispute(disputeId);
  const pi = idOf(d.payment_intent as string | Stripe.PaymentIntent | null);
  if (!pi) return "not_academy";
  const { data, error } = await db.rpc("apply_dispute_state", { p_payment_intent_id: pi, p_dispute_id: d.id, p_status: d.status });
  if (error) throw error; // includes unknown_dispute_status: alert, don't guess
  if (data === "order_not_found") {
    if (await isAcademyPayment(s, pi)) throw new RetryLater("order_not_found");
    return "not_academy";
  }
  return data === "ignored_other_dispute_open" ? "dispute_ignored_other_open" : "dispute_applied";
}

export const HANDLED_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "charge.refunded",
  "charge.refund.updated",
  "refund.updated",
  "refund.failed",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
] as const;

/** Route one verified event. Objects are always re-fetched, so order and duplicates don't matter. */
export async function handleEvent(db: DB, s: StripeReads, event: Stripe.Event, ctx: { accountId: string; livemode: boolean }): Promise<Outcome> {
  const obj = event.data.object as { id: string; object: string; charge?: string | { id: string } | null };
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return fulfillSession(db, s, obj.id, ctx);
    case "checkout.session.async_payment_failed":
      return "unpaid"; // cards only, so this shouldn't happen; logged by the caller
    case "charge.refunded":
      return applyRefund(db, s, obj.id);
    case "charge.refund.updated": // data.object is a Refund (verified), not a Charge
    case "refund.updated":
    case "refund.failed": {
      const chargeId = idOf(obj.charge);
      return chargeId ? applyRefund(db, s, chargeId) : "ignored";
    }
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.closed":
      return applyDispute(db, s, obj.id);
    default:
      return "ignored";
  }
}
