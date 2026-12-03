import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AudioPanel, DangerZone, LessonDetails, PromptsPanel, ResourcesPanel, TranscriptPanel, VideoPanel, type EditorLessonFull } from "@/components/admin/lesson-editor";
import { AdminHeader, StatusPill } from "@/components/admin/ui";
import { bunnyConfigured } from "@/lib/bunny";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Edit lesson" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminLesson({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  if (!UUID.test(id) || !UUID.test(lessonId)) notFound();
  const db = adminClient();
  const { data: l } = await db.from("lessons").select("*, courses(title)").eq("id", lessonId).eq("course_id", id).maybeSingle();
  if (!l) notFound();

  const [{ data: m }, { data: res }, { data: prompts }, { data: t }, { count: progress }, { count: questions }, { data: siblings }] = await Promise.all([
    db.from("lesson_media").select("*").eq("lesson_id", lessonId).maybeSingle(),
    db.from("lesson_resources").select("id, title, kind, size_bytes").eq("lesson_id", lessonId).order("position"),
    db.from("reflection_questions").select("id, prompt").eq("lesson_id", lessonId).order("position"),
    db.from("lesson_transcripts").select("transcript_text, source, edited_at").eq("lesson_id", lessonId).maybeSingle(),
    db.from("lesson_progress").select("lesson_id", { count: "exact", head: true }).eq("lesson_id", lessonId),
    db.from("questions").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId),
    db.from("lessons").select("id, title").eq("course_id", id).order("position"),
  ]);
  // Admin preview of the audio (short-lived).
  const audioUrl = m?.audio_path ? (await db.storage.from("lesson-audio").createSignedUrl(m.audio_path, 60 * 60)).data?.signedUrl ?? null : null;

  const lesson: EditorLessonFull = {
    id: l.id, courseId: id, title: l.title, description: l.description ?? "", published: l.published, preview: l.is_free_preview, duration: l.duration_seconds,
    video: { status: m?.video_status ?? "none", filename: m?.upload_filename ?? null, error: m?.video_error ?? null, configured: bunnyConfigured() },
    audio: m?.audio_path ? { duration: m.audio_duration_seconds, url: audioUrl } : null,
    resources: (res ?? []).map((r) => ({ id: r.id, title: r.title, kind: r.kind, size: r.size_bytes })),
    prompts: prompts ?? [],
    transcript: { text: t?.transcript_text ?? "", source: t?.source ?? null, editedAt: t?.edited_at ?? null },
    hasHistory: (progress ?? 0) + (questions ?? 0) > 0,
  };
  const idx = (siblings ?? []).findIndex((s) => s.id === lessonId);
  const prev = idx > 0 ? siblings![idx - 1] : null;
  const next = idx >= 0 && idx < (siblings?.length ?? 0) - 1 ? siblings![idx + 1] : null;
  const courseTitle = (l.courses as { title: string } | null)?.title ?? "Course";

  return (
    <>
      <AdminHeader
        title={l.title}
        eyebrow={<Link href={`/admin/courses/${id}`} className="hover:underline">← {courseTitle}</Link>}
        actions={
          <nav aria-label="Other lessons" className="flex gap-2">
            {prev && <Link href={`/admin/courses/${id}/lessons/${prev.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 font-bold hover:bg-cream">← Previous</Link>}
            {next && <Link href={`/admin/courses/${id}/lessons/${next.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 font-bold hover:bg-cream">Next →</Link>}
          </nav>
        }
      >
        <span className="flex flex-wrap items-center gap-2">
          Lesson {idx + 1} of {siblings?.length ?? 0}
          <StatusPill tone={l.published ? "ok" : "warn"}>{l.published ? "Published" : "Unpublished"}</StatusPill>
          {l.is_free_preview && <StatusPill tone="gold">Free preview</StatusPill>}
        </span>
      </AdminHeader>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-6 self-start">
          <VideoPanel lesson={lesson} />
          <AudioPanel lesson={lesson} />
          <TranscriptPanel lesson={lesson} />
        </div>
        <div className="grid grid-cols-1 gap-6 self-start">
          <LessonDetails lesson={lesson} />
          <ResourcesPanel lesson={lesson} />
          <PromptsPanel lesson={lesson} />
          <DangerZone lesson={lesson} />
        </div>
      </div>
    </>
  );
}
