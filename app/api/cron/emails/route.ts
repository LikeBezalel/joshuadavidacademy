import { cronAuthorized } from "@/lib/cron-auth";
import { defaultSender, processOutbox } from "@/lib/email/outbox";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every minute: send queued emails (also kicked right after purchases and answers). */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const sender = defaultSender();
  if (!sender) return Response.json({ skipped: "email not configured" });
  return Response.json(await processOutbox(adminClient(), sender, 200));
}
