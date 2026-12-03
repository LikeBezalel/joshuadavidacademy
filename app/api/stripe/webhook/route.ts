import type Stripe from "stripe";
import { kickOutbox } from "@/lib/email/kick";
import { handleEvent, RetryLater, stripeReads } from "@/lib/payments/webhook";
import { accountId, keyLivemode, stripe, stripeConfigured } from "@/lib/stripe";
import { adminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/observability";

// Raw body + Node crypto for signature verification.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe webhook (PLAN §4.3). Verify the signature on the raw body, reject a
 * test/live mismatch, then re-fetch the object and apply it through an
 * idempotent database function. Any unexpected error returns 500 so Stripe
 * retries; the reconciliation cron is the second safety net. The success page
 * never grants access — only this path (and reconciliation) does.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeConfigured() || !secret) return new Response("not configured", { status: 503 });
  const raw = await req.text(); // never re-serialise before verifying
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(raw, sig, secret);
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  if (event.livemode !== keyLivemode()) return new Response("mode mismatch", { status: 400 });

  const db = adminClient();
  const { data: seen } = await db.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seen) return Response.json({ received: true, duplicate: true });

  try {
    const outcome = await handleEvent(db, stripeReads(stripe()), event, { accountId: event.account ?? (await accountId()), livemode: event.livemode });
    await db.from("stripe_events").upsert({ id: event.id, type: event.type, livemode: event.livemode });
    if (outcome === "fulfilled" || outcome === "refund_applied") kickOutbox(); // receipt goes out within seconds
    if (outcome === "unpaid" && event.type === "checkout.session.async_payment_failed") console.warn("[stripe] async payment failed", event.id);
    return Response.json({ received: true, outcome });
  } catch (e) {
    reportError("stripe webhook", e, { type: event.type, event: event.id, retry_later: e instanceof RetryLater });
    return new Response("retry", { status: 500 });
  }
}
