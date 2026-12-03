import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Non-secret settings anyone may read (RLS: app_settings readable). */
export const getPublicSettings = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("key, value").in("key", ["support_email", "conference_promo_code"]);
  const v = Object.fromEntries((data ?? []).map((r) => [r.key, typeof r.value === "string" ? r.value : ""]));
  return { supportEmail: (v.support_email as string) || null, conferencePromoCode: (v.conference_promo_code as string) || null };
});

/** The first free-preview lesson of a published course (for "watch free"). */
export async function getFreeLesson(courseId: string): Promise<{ id: string; title: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("lessons").select("id, title").eq("course_id", courseId).eq("published", true).eq("is_free_preview", true).order("position").limit(1).maybeSingle();
  return data;
}
