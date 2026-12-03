import "server-only";
import type Stripe from "stripe";
import { applyDispute, applyRefund, fulfillSession, RetryLater, type StripeReads } from "@/lib/payments/webhook";
import type { adminClient } from "@/lib/supabase/admin";

type DB = ReturnType<typeof adminClient>;
const DAY = 86400;

export type ReconcileReport = { sessionsChecked: number; fulfilled: number; refundsApplied: number; disputesApplied: number; errors: string[] };

/**
 * Safety net for missed or failed webhooks (PLAN §4.3), run every 15 minutes:
 * fulfil paid academy sessions from the last 7 days that have no order, and
 * re-apply the current state of recent refunds and disputes. Every step uses
 * the same idempotent functions as the webhook.
 */
export async function reconcile(db: DB, s: Stripe, reads: StripeReads, ctx: { accountId: string; livemode: boolean }, now = Date.now()): Promise<ReconcileReport> {
  const since = Math.floor(now / 1000) - 7 * DAY;
  const report: ReconcileReport = { sessionsChecked: 0, fulfilled: 0, refundsApplied: 0, disputesApplied: 0, errors: [] };
  const note = (what: string, e: unknown) => report.errors.push(`${what}: ${e instanceof RetryLater ? e.message : e instanceof Error ? e.message : String(e)}`.slice(0, 300));

  for await (const session of s.checkout.sessions.list({ created: { gte: since }, status: "complete", limit: 100 })) {
    if (!session.metadata?.course_id) continue;
    report.sessionsChecked += 1;
    const { data: order } = await db.from("orders").select("id").eq("stripe_checkout_session_id", session.id).maybeSingle();
    if (order) continue;
    try {
      if ((await fulfillSession(db, reads, session.id, ctx)) === "fulfilled") report.fulfilled += 1;
    } catch (e) { note(`session ${session.id}`, e); }
  }

  for await (const refund of s.refunds.list({ created: { gte: since }, limit: 100 })) {
    const charge = typeof refund.charge === "string" ? refund.charge : refund.charge?.id;
    if (!charge) continue;
    try {
      if ((await applyRefund(db, reads, charge)) === "refund_applied") report.refundsApplied += 1;
    } catch (e) { note(`refund ${refund.id}`, e); }
  }

  // Disputes can stay open for months: look back 120 days.
  for await (const d of s.disputes.list({ created: { gte: Math.floor(now / 1000) - 120 * DAY }, limit: 100 })) {
    try {
      const r = await applyDispute(db, reads, d.id);
      if (r === "dispute_applied") report.disputesApplied += 1;
    } catch (e) { note(`dispute ${d.id}`, e); }
  }
  return report;
}
