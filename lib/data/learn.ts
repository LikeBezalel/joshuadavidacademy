import "server-only";
import { cache } from "react";
import type { CoverTheme } from "@/components/course/course-art";
import { bunnyConfigured, signEmbedUrl } from "@/lib/bunny";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { coverUrl } from "@/lib/storage";

export type LessonRow = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  number: number; // 1-based among published lessons
  durationSeconds: number | null;
  isFreePreview: boolean;
  completed: boolean;
  positionSeconds: number;
  maxPositionSeconds: number;
};

export type StudentCourse = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  theme: CoverTheme;
  imageUrl: string | null;
  status: "draft" | "published" | "archived";
  hasAccess: boolean;
  suspended: boolean;
  lessons: LessonRow[];
  completedCount: number;
  progress: number;
  nextLesson: LessonRow | null;
  certificateId: string | null;
};

/**
 * A course as the signed-in student sees it. Reads through RLS (published
 * courses, or archived ones they own). Access is the single rule
 * has_course_access(); suspension shows separately so the page can explain it.
 */
export const getStudentCourse = cache(async (slug: string, userId: string): Promise<StudentCourse | null> => {
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("courses")
    .select("id, slug, title, subtitle, description, cover_theme, cover_image_path, status")
    .eq("slug", slug)
    .maybeSingle();
  if (!c) return null;

  const [{ data: access }, { data: enrollment }, { data: lessons }, { data: cert }] = await Promise.all([
    supabase.rpc("has_course_access", { p_course: c.id }),
    supabase.from("enrollments").select("suspended_at").eq("user_id", userId).eq("course_id", c.id).is("revoked_at", null).maybeSingle(),
    supabase.from("lessons").select("id, title, description, position, duration_seconds, is_free_preview").eq("course_id", c.id).eq("published", true).order("position"),
    supabase.from("certificates").select("id").eq("user_id", userId).eq("course_id", c.id).is("revoked_at", null).maybeSingle(),
  ]);
  const ids = (lessons ?? []).map((l) => l.id);
  const { data: progress } = ids.length
    ? await supabase.from("lesson_progress").select("lesson_id, completed_at, last_position_seconds, max_position_seconds").eq("user_id", userId).in("lesson_id", ids)
    : { data: [] };
  const prog = new Map((progress ?? []).map((p) => [p.lesson_id, p]));

  const rows: LessonRow[] = (lessons ?? []).map((l, i) => {
    const p = prog.get(l.id);
    return {
      id: l.id,
      title: l.title,
      description: l.description,
      position: l.position,
      number: i + 1,
      durationSeconds: l.duration_seconds,
      isFreePreview: l.is_free_preview,
      completed: !!p?.completed_at,
      positionSeconds: p?.last_position_seconds ?? 0,
      maxPositionSeconds: p?.max_position_seconds ?? 0,
    };
  });
  const completedCount = rows.filter((r) => r.completed).length;
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    description: c.description,
    theme: c.cover_theme as CoverTheme,
    imageUrl: coverUrl(c.cover_image_path),
    status: c.status,
    hasAccess: access === true,
    suspended: !!enrollment?.suspended_at,
    lessons: rows,
    completedCount,
    progress: rows.length ? Math.round((100 * completedCount) / rows.length) : 0,
    nextLesson: rows.find((r) => !r.completed && r.positionSeconds > 0) ?? rows.find((r) => !r.completed) ?? null,
    certificateId: cert?.id ?? null,
  };
});

export type LessonMedia = {
  video: { status: "none" | "uploading" | "processing" | "ready" | "failed"; embedSrc: string | null };
  audio: { url: string; durationSeconds: number | null } | null;
};

/**
 * Media for a lesson the caller has ALREADY been authorized to view
 * (canViewLesson). lesson_media is admin-only under RLS, so this reads with
 * the service client and returns only short-lived signed URLs — never the
 * Bunny keys, video IDs for other lessons, or storage paths.
 */
export async function getLessonMedia(lessonId: string, opts: { startAt?: number; durationSeconds?: number | null }): Promise<LessonMedia> {
  const db = adminClient();
  const { data: m } = await db.from("lesson_media").select("bunny_video_id, video_status, audio_path, audio_duration_seconds").eq("lesson_id", lessonId).maybeSingle();
  const status = m?.video_status ?? "none";
  const embedSrc = m?.bunny_video_id && status === "ready" && bunnyConfigured() ? signEmbedUrl(m.bunny_video_id, { startAt: opts.startAt }).src : null;

  let audio: LessonMedia["audio"] = null;
  if (m?.audio_path) {
    // Long enough to finish the lesson after pausing; the player re-requests on expiry.
    const ttl = Math.max(opts.durationSeconds ?? m.audio_duration_seconds ?? 0, 0) + 6 * 60 * 60;
    const { data } = await db.storage.from("lesson-audio").createSignedUrl(m.audio_path, ttl);
    if (data?.signedUrl) audio = { url: data.signedUrl, durationSeconds: m.audio_duration_seconds };
  }
  return { video: { status, embedSrc }, audio };
}

/** The one lesson-level access rule (published + (preview or course access), or admin). */
export async function canViewLesson(userId: string, lessonId: string): Promise<boolean> {
  const { data, error } = await adminClient().rpc("user_can_view_lesson", { p_user: userId, p_lesson: lessonId });
  if (error) throw new Error("access_check_failed");
  return data === true;
}

export type LessonExtras = {
  transcript: string | null;
  resources: { id: string; title: string; kind: string; sizeBytes: number | null }[];
  reflections: { id: string; prompt: string; response: string }[];
};

export async function getLessonExtras(lessonId: string, userId: string): Promise<LessonExtras> {
  const supabase = await createClient();
  const [{ data: t }, { data: res }, { data: qs }] = await Promise.all([
    supabase.from("lesson_transcripts").select("transcript_text").eq("lesson_id", lessonId).maybeSingle(),
    supabase.from("lesson_resources").select("id, title, kind, size_bytes").eq("lesson_id", lessonId).order("position"),
    supabase.from("reflection_questions").select("id, prompt").eq("lesson_id", lessonId).order("position"),
  ]);
  const qIds = (qs ?? []).map((q) => q.id);
  const { data: answers } = qIds.length
    ? await supabase.from("reflection_responses").select("question_id, response").eq("user_id", userId).in("question_id", qIds)
    : { data: [] };
  const byQ = new Map((answers ?? []).map((a) => [a.question_id, a.response]));
  return {
    transcript: t?.transcript_text?.trim() || null,
    resources: (res ?? []).map((r) => ({ id: r.id, title: r.title, kind: r.kind, sizeBytes: r.size_bytes })),
    reflections: (qs ?? []).map((q) => ({ id: q.id, prompt: q.prompt, response: byQ.get(q.id) ?? "" })),
  };
}

export type StudentQuiz = {
  id: string;
  title: string;
  passPercent: number;
  questions: { id: string; prompt: string; options: { id: string; body: string }[] }[];
  last: { scorePercent: number; passed: boolean; at: string } | null;
  best: number | null;
};

/**
 * The lesson's quiz, if quizzes are on, it's published and the student can view
 * the lesson (all enforced by RLS). Only granted columns are selected: never
 * the answer key or explanations.
 */
export async function getLessonQuiz(lessonId: string, userId: string): Promise<StudentQuiz | null> {
  const supabase = await createClient();
  const { data: q } = await supabase
    .from("quizzes")
    .select("id, title, pass_percent, quiz_questions(id, prompt, position, quiz_options(id, body, position))")
    .eq("lesson_id", lessonId)
    .maybeSingle();
  if (!q || !q.quiz_questions.length) return null;
  const { data: attempts } = await supabase.from("quiz_attempts").select("score_percent, passed, submitted_at").eq("quiz_id", q.id).eq("user_id", userId).order("submitted_at", { ascending: false }).limit(50);
  const byPos = <T extends { position: number }>(a: T[]) => [...a].sort((x, y) => x.position - y.position);
  const last = attempts?.[0];
  return {
    id: q.id,
    title: q.title,
    passPercent: q.pass_percent,
    questions: byPos(q.quiz_questions).map((x) => ({ id: x.id, prompt: x.prompt, options: byPos(x.quiz_options).map((o) => ({ id: o.id, body: o.body })) })),
    last: last ? { scorePercent: last.score_percent, passed: last.passed, at: last.submitted_at } : null,
    best: attempts?.length ? Math.max(...attempts.map((a) => a.score_percent)) : null,
  };
}

export type ListenLesson = {
  lessonId: string;
  number: number;
  title: string;
  durationSeconds: number | null;
  positionSeconds: number;
  completed: boolean;
  audioUrl: string | null;
};

/** One lesson's listening data, for a student who may view it (else null). */
export async function getListenLesson(slug: string, lessonId: string, userId: string): Promise<{ course: StudentCourse; lesson: ListenLesson } | null> {
  const course = await getStudentCourse(slug, userId);
  const row = course?.lessons.find((l) => l.id === lessonId);
  if (!course || !row || !(await canViewLesson(userId, row.id))) return null;
  const media = await getLessonMedia(row.id, { durationSeconds: row.durationSeconds });
  return {
    course,
    lesson: {
      lessonId: row.id,
      number: row.number,
      title: row.title,
      durationSeconds: media.audio?.durationSeconds ?? row.durationSeconds,
      positionSeconds: row.completed ? 0 : row.positionSeconds,
      completed: row.completed,
      audioUrl: media.audio?.url ?? null,
    },
  };
}
