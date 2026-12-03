"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, audit, type AdminResult } from "@/lib/admin";
import { stripe, stripeConfigured } from "@/lib/stripe";

/**
 * Refund through Stripe. Access is NOT changed here: the charge.refunded /
 * refund webhooks (and reconciliation) apply it, so there is one path.
 * The idempotency key includes what was already refunded, so a double click
 * makes one refund, while a later second partial refund is still possible.
 */
export async function refundOrder(orderId: string, amountCents: number | null): Promise<AdminResult> {
  if (!z.uuid().safeParse(orderId).success) return { ok: false, error: "Unknown order." };
  if (!stripeConfigured()) return { ok: false, error: "Stripe isn't connected." };
  return adminAction(async ({ actor, db }) => {
    const { data: o } = await db.from("orders").select("stripe_payment_intent_id, amount_total_cents, amount_refunded_cents").eq("id", orderId).maybeSingle();
    if (!o) return { ok: false, error: "Unknown order." };
    if (!o.stripe_payment_intent_id) return { ok: false, error: "This order had no payment (100% discount), so there's nothing to refund." };
    const remaining = o.amount_total_cents - o.amount_refunded_cents;
    const amount = amountCents ?? remaining;
    if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) return { ok: false, error: `Enter an amount up to ${(remaining / 100).toFixed(2)}.` };
    try {
      const refund = await stripe().refunds.create(
        { payment_intent: o.stripe_payment_intent_id, ...(amount < remaining ? { amount } : {}), metadata: { order_id: orderId, admin_id: actor.id } },
        { idempotencyKey: `jda-refund-${orderId}-${o.amount_refunded_cents}-${amount}` },
      );
      await audit(db, actor, "refund.issue", "order", orderId, { amount_cents: amount, refund_id: refund.id, full: amount === remaining });
    } catch (e) {
      const msg = (e as { message?: string }).message;
      return { ok: false, error: `Stripe declined the refund${msg ? `: ${msg}` : "."}` };
    }
    revalidatePath("/admin/orders");
    return { ok: true };
  });
}

export async function markReviewed(orderId: string, note: string): Promise<AdminResult> {
  if (!z.uuid().safeParse(orderId).success) return { ok: false, error: "Unknown order." };
  return adminAction(async ({ actor, db }) => {
    const { data: o } = await db.from("orders").select("review_reason").eq("id", orderId).maybeSingle();
    const { error } = await db.from("orders").update({ needs_review: false }).eq("id", orderId);
    if (error) return { ok: false, error: "Couldn't update the order." };
    await audit(db, actor, "order.reviewed", "order", orderId, { review_reason: o?.review_reason, note: note.slice(0, 500) });
    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    return { ok: true };
  });
}
