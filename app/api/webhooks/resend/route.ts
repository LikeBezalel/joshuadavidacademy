import { Resend } from "resend";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAP: Record<string, string> = {
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.bounced": "bounced",
  "email.complained": "complained",
};

/** Resend delivery events (Svix-signed; verified on the raw body with the SDK). */
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return new Response("not configured", { status: 503 });
  const payload = await req.text();
  let event: { type: string; data?: { email_id?: string } };
  try {
    event = new Resend(process.env.RESEND_API_KEY ?? "re_unused").webhooks.verify({
      payload,
      headers: { id: req.headers.get("svix-id") ?? "", timestamp: req.headers.get("svix-timestamp") ?? "", signature: req.headers.get("svix-signature") ?? "" },
      webhookSecret: secret,
    }) as typeof event;
  } catch {
    return new Response("invalid signature", { status: 400 });
  }
  const status = MAP[event.type];
  const id = event.data?.email_id;
  if (status && id) {
    const { error } = await adminClient().rpc("record_email_delivery", { p_provider_message_id: id, p_delivery_status: status });
    if (error) return new Response("retry", { status: 500 });
  }
  return Response.json({ received: true });
}
