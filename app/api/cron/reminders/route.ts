import { cronAuthorized } from "@/lib/cron-auth";
import { kickOutbox } from "@/lib/email/kick";
import { adminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily: queue "pick up where you left off" emails (queue_study_reminders
 * decides who: inactive 7+ days, unfinished course, opted in, at most weekly).
 * The emails cron sends them.
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const { data, error } = await adminClient().rpc("queue_study_reminders", { p_limit: 2000 });
  if (error) {
    reportError("reminders cron", error);
    return Response.json({ error: "queue_failed" }, { status: 500 });
  }
  if (data) kickOutbox();
  return Response.json({ queued: data ?? 0 });
}
