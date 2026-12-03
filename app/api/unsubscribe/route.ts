import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkUnsubscribeToken } from "@/lib/email/tokens";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const Q = z.object({ list: z.enum(["announcements", "reminders"]), u: z.uuid(), t: z.string().min(10).max(64) });

async function apply(req: NextRequest) {
  const q = Q.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success || !checkUnsubscribeToken(q.data.u, q.data.list, q.data.t)) return null;
  const patch = q.data.list === "announcements" ? { marketing_opt_in: false } : { reminder_emails: false };
  const { error } = await adminClient().from("profiles").update(patch).eq("id", q.data.u);
  return error ? null : q.data.list;
}

/**
 * POST: RFC 8058 one-click from mail apps (body "List-Unsubscribe=One-Click"),
 * or the confirm button on /unsubscribe (body "confirm=1", gets a redirect).
 */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const list = await apply(req);
  if (form?.get("confirm") === "1") return NextResponse.redirect(new URL(`/unsubscribe?${list ? `done=${list}` : "error=1"}`, req.url), 303);
  return list ? new Response(null, { status: 200 }) : new Response("invalid link", { status: 400 });
}

/** A person clicking the link: show a confirm button (link scanners prefetch GETs, so GET changes nothing). */
export async function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/unsubscribe?${req.nextUrl.searchParams}`, req.url), 303);
}
