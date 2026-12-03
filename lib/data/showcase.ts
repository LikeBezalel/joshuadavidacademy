import "server-only";
import { getSessionUser } from "@/lib/auth";
import { getCatalog, type CatalogCourse } from "@/lib/data/catalog";
import { stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

export type Access = "none" | "active" | "paused";

export type Showcase = {
  courses: CatalogCourse[];
  /** Per course id. Decided by has_course_access (the one access rule); "paused" = a suspended enrollment. */
  access: Record<string, Access>;
  signedIn: boolean;
  canBuy: boolean;
};

/** Everything the homepage carousel and the course stage need, fetched once by their shared layout. */
export async function getShowcase(): Promise<Showcase> {
  const [courses, user] = await Promise.all([getCatalog(), getSessionUser()]);
  const access: Record<string, Access> = {};
  if (user && courses.length) {
    const supabase = await createClient();
    const [checks, { data: enrollments }] = await Promise.all([
      Promise.all(courses.map((c) => supabase.rpc("has_course_access", { p_course: c.id }))),
      supabase.from("enrollments").select("course_id, suspended_at").eq("user_id", user.id).is("revoked_at", null),
    ]);
    const paused = new Set((enrollments ?? []).filter((e) => e.suspended_at).map((e) => e.course_id));
    courses.forEach((c, i) => {
      access[c.id] = checks[i]?.data === true ? "active" : paused.has(c.id) ? "paused" : "none";
    });
  }
  return { courses, access, signedIn: !!user, canBuy: stripeConfigured() };
}
