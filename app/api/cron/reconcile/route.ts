import { cronAuthorized } from "@/lib/cron-auth";
import { reconcile } from "@/lib/payments/reconcile";
import { stripeReads } from "@/lib/payments/webhook";
import { accountId, keyLivemode, stripe, stripeConfigured } from "@/lib/stripe";
import { adminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!stripeConfigured()) return Response.json({ skipped: "stripe not configured" });
  const s = stripe();
  const report = await reconcile(adminClient(), s, stripeReads(s), { accountId: await accountId(), livemode: keyLivemode() });
  if (report.errors.length) reportError("reconcile cron", new Error(`reconcile: ${report.errors.length} error(s)`), { first: String(report.errors[0]).slice(0, 300) });
  return Response.json(report, { status: report.errors.length ? 500 : 200 });
}
