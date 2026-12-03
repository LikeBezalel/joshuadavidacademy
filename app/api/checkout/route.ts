import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { startCheckout } from "@/lib/payments/checkout";
import { sameOrigin } from "@/lib/same-origin";
import { stripeConfigured } from "@/lib/stripe";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { reportError } from "@/lib/observability";

export const dynamic = "force-dynamic";

/** POST (form) { courseId } → 303 to Stripe Checkout, or back to the course page with a notice. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new Response("forbidden", { status: 403 });
  const form = await req.formData();
  const courseId = z.uuid().safeParse(form.get("courseId"));
  if (!courseId.success) return new Response("bad request", { status: 400 });

  const db = adminClient();
  const { data: course } = await db.from("courses").select("slug").eq("id", courseId.data).maybeSingle();
  if (!course) return new Response("not found", { status: 404 });
  const back = (notice: string) => NextResponse.redirect(new URL(`/courses/${course.slug}?checkout=${notice}`, req.url), 303);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(`/courses/${course.slug}?buy=1`)}`, req.url), 303);
  if (!stripeConfigured()) return back("unavailable");

  const { data: profile } = await db.from("profiles").select("id, email").eq("id", userId).single();
  if (!profile) return back("error");
  try {
    const r = await startCheckout(db, profile, courseId.data);
    return r.kind === "redirect" ? NextResponse.redirect(r.url, 303) : back(r.kind);
  } catch (e) {
    reportError("checkout", e);
    return back("error");
  }
}
