import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseDetails, CoverUpload, LessonManager, StatusControls, type EditorCourse } from "@/components/admin/course-editor";
import { AdminHeader, StatusPill } from "@/components/admin/ui";
import type { CoverTheme } from "@/components/course/course-art";
import { coverUrl } from "@/lib/storage";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Edit course" };

export default async function AdminCourse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = adminClient();
  const { data: c } = await db.from("courses").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: lessons }, { count: students }] = await Promise.all([
    db.from("lessons").select("id, title, published, is_free_preview, duration_seconds, position, lesson_media(video_status, audio_path)").eq("course_id", id).order("position"),
    db.from("enrollments").select("id", { count: "exact", head: true }).eq("course_id", id).is("revoked_at", null),
  ]);
  const course: EditorCourse = {
    id: c.id, slug: c.slug, title: c.title, subtitle: c.subtitle ?? "", description: c.description ?? "",
    price: (c.price_cents / 100).toFixed(c.price_cents % 100 ? 2 : 0), theme: c.cover_theme as CoverTheme, featured: c.is_featured,
    status: c.status, imageUrl: coverUrl(c.cover_image_path), students: students ?? 0,
    brandColor: c.brand_color ?? "", spineUrl: coverUrl(c.cover_spine_path), backUrl: coverUrl(c.cover_back_path),
  };
  const ls = (lessons ?? []).map((l) => ({
    id: l.id, title: l.title, published: l.published, preview: l.is_free_preview, duration: l.duration_seconds,
    video: l.lesson_media?.video_status ?? "none", hasAudio: !!l.lesson_media?.audio_path,
  }));

  return (
    <>
      <AdminHeader title={c.title} eyebrow={<Link href="/admin/courses" className="hover:underline">← Courses</Link>}>
        <span className="flex flex-wrap items-center gap-2">
          <StatusPill tone={c.status === "published" ? "ok" : c.status === "archived" ? "muted" : "warn"}>{c.status}</StatusPill>
          {students ?? 0} students enrolled
        </span>
      </AdminHeader>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-6 self-start">
          <LessonManager courseId={c.id} lessons={ls} />
          <CourseDetails course={course} />
        </div>
        <div className="grid grid-cols-1 gap-6 self-start">
          <StatusControls course={course} publishedLessons={ls.filter((l) => l.published).length} />
          <CoverUpload course={course} />
        </div>
      </div>
    </>
  );
}
