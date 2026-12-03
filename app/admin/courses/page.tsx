import type { Metadata } from "next";
import Link from "next/link";
import { CourseArt, type CoverTheme } from "@/components/course/course-art";
import { NewCourseForm } from "@/components/admin/new-course-form";
import { AdminHeader, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/data/catalog";
import { coverUrl } from "@/lib/storage";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Courses" };

export default async function AdminCourses() {
  const db = adminClient();
  const [{ data: courses }, { data: enrollments }] = await Promise.all([
    db.from("courses").select("id, slug, title, status, price_cents, currency, cover_theme, cover_image_path, is_featured, lessons(id, published)").order("sort_order"),
    db.from("enrollments").select("course_id").is("revoked_at", null),
  ]);
  const students = new Map<string, number>();
  for (const e of enrollments ?? []) students.set(e.course_id, (students.get(e.course_id) ?? 0) + 1);

  return (
    <>
      <AdminHeader title="Courses" actions={<NewCourseForm />} />
      <ul className="grid gap-4">
        {(courses ?? []).map((c) => {
          const published = c.lessons.filter((l) => l.published).length;
          return (
            <li key={c.id}>
              <Link href={`/admin/courses/${c.id}`} className="card flex items-center gap-5 p-4 hover:bg-cream/40 sm:p-5">
                <div className="aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-xl shadow-md sm:w-20">
                  <CourseArt title={c.title} slug={c.slug} theme={c.cover_theme as CoverTheme} imageUrl={coverUrl(c.cover_image_path)} titleSize="sm" showTitle={false} className="size-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[1.25rem] font-extrabold">{c.title}</span>
                    <StatusPill tone={c.status === "published" ? "ok" : c.status === "archived" ? "muted" : "warn"}>{c.status === "published" ? "Published" : c.status === "archived" ? "Archived" : "Draft"}</StatusPill>
                    {c.is_featured && <StatusPill tone="gold">Featured</StatusPill>}
                  </div>
                  <p className="mt-1 text-muted">
                    {formatPrice(c.price_cents, c.currency)} · {published} of {c.lessons.length} lessons published · {students.get(c.id) ?? 0} students
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
        {!courses?.length && <li className="card p-8 text-muted">No courses yet. Create the first one.</li>}
      </ul>
    </>
  );
}
