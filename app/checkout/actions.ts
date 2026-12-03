"use server";

import { getSessionUser } from "@/lib/auth";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

export type CheckoutState =
  | { state: "ready"; slug: string; title: string }
  | { state: "pending"; title: string | null }
  | { state: "unknown" };

/**
 * Read-only status for the success page. Looks the session up at Stripe only
 * to learn which course it was for (and that it belongs to this student), then
 * checks the student's own enrollment through RLS. Grants nothing.
 */
export async function checkoutStatus(sessionId: string | null): Promise<CheckoutState> {
  const user = await getSessionUser();
  if (!user || !sessionId || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId) || !stripeConfigured()) return { state: "unknown" };
  const session = await stripe().checkout.sessions.retrieve(sessionId).catch(() => null);
  const courseId = session?.metadata?.course_id;
  if (!session || !courseId || session.metadata?.user_id !== user.id) return { state: "unknown" };
  const supabase = await createClient();
  const [{ data: course }, { data: access }] = await Promise.all([
    supabase.from("courses").select("slug, title").eq("id", courseId).maybeSingle(),
    supabase.rpc("has_course_access", { p_course: courseId }),
  ]);
  if (access === true && course) return { state: "ready", slug: course.slug, title: course.title };
  return { state: "pending", title: course?.title ?? null };
}
