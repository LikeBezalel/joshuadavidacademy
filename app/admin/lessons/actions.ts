"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, audit, dbMessage, type AdminResult } from "@/lib/admin";
import { bunnyConfigured, createVideo, deleteVideo, getVideo, signTusUpload, statusFromVideo } from "@/lib/bunny";
import { publicEnv as env } from "@/lib/env";

const Id = z.uuid();
const bad = (error = "Unknown lesson."): { ok: false; error: string } => ({ ok: false, error });

async function courseOf(db: Parameters<Parameters<typeof adminAction>[0]>[0]["db"], lessonId: string) {
  const { data } = await db.from("lessons").select("course_id, title, published").eq("id", lessonId).maybeSingle();
  return data;
}
function refresh(courseId: string, lessonId: string) {
  revalidatePath(`/admin/courses/${courseId}/lessons/${lessonId}`);
  revalidatePath(`/admin/courses/${courseId}`);
}

// ---------------------------------------------------------------------------
// Details
// ---------------------------------------------------------------------------
const LessonFields = z.object({
  id: Id,
  title: z.string().trim().min(1, "Give the lesson a title.").max(200),
  description: z.string().trim().max(5000),
  published: z.boolean(),
  is_free_preview: z.boolean(),
});

export async function updateLesson(input: z.input<typeof LessonFields>): Promise<AdminResult> {
  const p = LessonFields.safeParse(input);
  if (!p.success) return bad(p.error.issues[0]?.message);
  const { id, ...fields } = p.data;
  return adminAction(async ({ actor, db }) => {
    const l = await courseOf(db, id);
    if (!l) return bad();
    if (l.published && !fields.published) {
      // A published course must keep at least one published lesson.
      const [{ data: c }, { count }] = await Promise.all([
        db.from("courses").select("status").eq("id", l.course_id).single(),
        db.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", l.course_id).eq("published", true),
      ]);
      if (c?.status === "published" && (count ?? 0) <= 1) return bad("This is the only published lesson in a published course. Archive the course or publish another lesson first.");
    }
    const { error } = await db.from("lessons").update({ ...fields, description: fields.description || null }).eq("id", id);
    if (error) return bad(dbMessage(error));
    await audit(db, actor, "lesson.update", "lesson", id, fields);
    refresh(l.course_id, id);
    return { ok: true };
  });
}

export async function deleteLesson(id: string): Promise<AdminResult<string>> {
  if (!Id.safeParse(id).success) return bad();
  return adminAction(async ({ actor, db }) => {
    const l = await courseOf(db, id);
    if (!l) return bad();
    if (l.published) return bad("Unpublish the lesson before deleting it.");
    const [{ data: m }, { data: files }] = await Promise.all([
      db.from("lesson_media").select("bunny_video_id, audio_path").eq("lesson_id", id).maybeSingle(),
      db.from("lesson_resources").select("storage_path").eq("lesson_id", id),
    ]);
    const { error } = await db.from("lessons").delete().eq("id", id);
    if (error) return bad(dbMessage(error));
    // Media cleanup after the row is gone (best effort; orphans are harmless and listed in Settings later).
    if (m?.bunny_video_id && bunnyConfigured()) await deleteVideo(m.bunny_video_id).catch(() => {});
    if (m?.audio_path) await db.storage.from("lesson-audio").remove([m.audio_path]);
    if (files?.length) await db.storage.from("lesson-files").remove(files.map((f) => f.storage_path));
    await audit(db, actor, "lesson.delete", "lesson", id, { course_id: l.course_id, title: l.title });
    revalidatePath(`/admin/courses/${l.course_id}`);
    return { ok: true, data: l.course_id };
  });
}

// ---------------------------------------------------------------------------
// Video (Bunny Stream, TUS direct from the browser; keys never leave the server)
// ---------------------------------------------------------------------------
export type VideoUpload = { videoId: string; endpoint: string; headers: Record<string, string> };

export async function startVideoUpload(lessonId: string, filename: string): Promise<AdminResult<VideoUpload>> {
  if (!Id.safeParse(lessonId).success) return bad();
  if (!bunnyConfigured()) return bad("Video hosting isn't connected yet. Add the Bunny Stream keys to the site settings first.");
  return adminAction(async ({ actor, db }) => {
    const l = await courseOf(db, lessonId);
    if (!l) return bad();
    const { data: m } = await db.from("lesson_media").select("bunny_video_id").eq("lesson_id", lessonId).maybeSingle();
    const videoId = await createVideo(l.title);
    const { error } = await db.from("lesson_media").upsert({
      lesson_id: lessonId, bunny_video_id: videoId, video_status: "uploading", video_error: null, video_event_at: null,
      upload_filename: filename.slice(0, 200),
    });
    if (error) {
      await deleteVideo(videoId).catch(() => {});
      return bad(dbMessage(error));
    }
    // Replacing: the old video is removed now (students see "processing" until the new one is ready).
    if (m?.bunny_video_id) await deleteVideo(m.bunny_video_id).catch(() => {});
    await audit(db, actor, m?.bunny_video_id ? "lesson.video_replaced" : "lesson.video_uploaded", "lesson", lessonId, { video_id: videoId, filename });
    const { endpoint, headers } = signTusUpload(videoId);
    return { ok: true, data: { videoId, endpoint, headers } };
  });
}

/** Re-sign an interrupted upload — only for the lesson's current video (docs: check ownership before re-signing). */
export async function resumeVideoUpload(lessonId: string, videoId: string): Promise<AdminResult<VideoUpload>> {
  if (!Id.safeParse(lessonId).success) return bad();
  return adminAction(async ({ db }) => {
    const { data: m } = await db.from("lesson_media").select("bunny_video_id, video_status").eq("lesson_id", lessonId).maybeSingle();
    if (!m || m.bunny_video_id !== videoId || m.video_status !== "uploading") return bad("That upload is no longer current. Start it again.");
    const { endpoint, headers } = signTusUpload(videoId);
    return { ok: true, data: { videoId, endpoint, headers } };
  });
}

export async function finishVideoUpload(lessonId: string, videoId: string): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success) return bad();
  return adminAction(async ({ db }) => {
    await db.from("lesson_media").update({ video_status: "processing" }).eq("lesson_id", lessonId).eq("bunny_video_id", videoId).eq("video_status", "uploading");
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

/** Ask Bunny directly (backs up the webhook; also fills the duration). */
export async function refreshVideoStatus(lessonId: string): Promise<AdminResult<string>> {
  if (!Id.safeParse(lessonId).success) return bad();
  if (!bunnyConfigured()) return bad("Video hosting isn't connected yet.");
  return adminAction(async ({ db }) => {
    const { data: m } = await db.from("lesson_media").select("bunny_video_id, video_status").eq("lesson_id", lessonId).maybeSingle();
    if (!m?.bunny_video_id) return { ok: true, data: "none" };
    const v = await getVideo(m.bunny_video_id).catch(() => null);
    if (!v) return bad("Couldn't reach Bunny Stream. Try again in a minute.");
    const status = statusFromVideo(v.status);
    // Don't move an in-progress browser upload backwards/forwards from here.
    if (m.video_status === "uploading" && status === "uploading") return { ok: true, data: "uploading" };
    await db.from("lesson_media").update({ video_status: status, video_error: status === "failed" ? "Bunny could not process this file." : null }).eq("lesson_id", lessonId).eq("bunny_video_id", m.bunny_video_id);
    if (status === "ready" && v.length > 0) await db.from("lessons").update({ duration_seconds: Math.round(v.length) }).eq("id", lessonId);
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true, data: status };
  });
}

export async function removeVideo(lessonId: string): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success) return bad();
  return adminAction(async ({ actor, db }) => {
    const { data: m } = await db.from("lesson_media").select("bunny_video_id").eq("lesson_id", lessonId).maybeSingle();
    if (!m?.bunny_video_id) return { ok: true };
    await db.from("lesson_media").update({ bunny_video_id: null, video_status: "none", video_error: null, upload_filename: null, video_event_at: null }).eq("lesson_id", lessonId);
    if (bunnyConfigured()) await deleteVideo(m.bunny_video_id).catch(() => {});
    await audit(db, actor, "lesson.video_removed", "lesson", lessonId, { video_id: m.bunny_video_id });
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Files into Supabase Storage: resumable (TUS) with a server-signed upload
// token in `x-signature` (Supabase docs, "Presigned uploads"). No storage keys
// or admin JWT power reach the browser beyond this one path.
// ---------------------------------------------------------------------------
export type StorageUpload = { path: string; endpoint: string; token: string; apikey: string; bucket: string };

const AUDIO_TYPES: Record<string, string> = { "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3" };

async function signedStorageUpload(db: Parameters<Parameters<typeof adminAction>[0]>[0]["db"], bucket: string, path: string): Promise<AdminResult<StorageUpload>> {
  const { data, error } = await db.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) return bad("Couldn't start the upload.");
  return { ok: true, data: { path, token: data.token, bucket, endpoint: `${env.supabaseUrl}/storage/v1/upload/resumable/sign`, apikey: env.supabasePublishableKey } };
}

export async function audioUploadUrl(lessonId: string, contentType: string): Promise<AdminResult<StorageUpload>> {
  const ext = AUDIO_TYPES[contentType];
  if (!Id.safeParse(lessonId).success) return bad();
  if (!ext) return bad("Upload an M4A, AAC or MP3 audio file.");
  return adminAction(async ({ db }) => signedStorageUpload(db, "lesson-audio", `${lessonId}/${crypto.randomUUID()}.${ext}`));
}

export async function setAudio(lessonId: string, path: string | null, durationSeconds: number | null): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success || (path !== null && !path.startsWith(`${lessonId}/`))) return bad();
  const dur = durationSeconds && Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.round(durationSeconds) : null;
  return adminAction(async ({ actor, db }) => {
    const { data: m } = await db.from("lesson_media").select("audio_path").eq("lesson_id", lessonId).maybeSingle();
    const { error } = await db.from("lesson_media").upsert({ lesson_id: lessonId, audio_path: path, audio_duration_seconds: path ? dur : null });
    if (error) return bad(dbMessage(error));
    if (m?.audio_path && m.audio_path !== path) await db.storage.from("lesson-audio").remove([m.audio_path]);
    await audit(db, actor, path ? (m?.audio_path ? "lesson.audio_replaced" : "lesson.audio_added") : "lesson.audio_removed", "lesson", lessonId, { duration_seconds: dur });
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

export async function resourceUploadUrl(lessonId: string): Promise<AdminResult<StorageUpload>> {
  if (!Id.safeParse(lessonId).success) return bad();
  return adminAction(async ({ db }) => signedStorageUpload(db, "lesson-files", `${lessonId}/${crypto.randomUUID()}.pdf`));
}

const ResourceFields = z.object({
  title: z.string().trim().min(1, "Give the file a title.").max(200),
  kind: z.enum(["study_guide", "notes", "other"]),
});

export async function addResource(lessonId: string, path: string, sizeBytes: number, fields: z.input<typeof ResourceFields>): Promise<AdminResult> {
  const p = ResourceFields.safeParse(fields);
  if (!Id.safeParse(lessonId).success || !path.startsWith(`${lessonId}/`)) return bad();
  if (!p.success) return bad(p.error.issues[0]?.message);
  return adminAction(async ({ actor, db }) => {
    const { data: last } = await db.from("lesson_resources").select("position").eq("lesson_id", lessonId).order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("lesson_resources").insert({ lesson_id: lessonId, storage_path: path, size_bytes: Math.max(0, Math.round(sizeBytes)), position: (last?.position ?? 0) + 1, ...p.data }).select("id").single();
    if (error || !data) return bad(dbMessage(error));
    await audit(db, actor, "lesson.resource_added", "lesson_resource", data.id, { lesson_id: lessonId, title: p.data.title });
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

export async function updateResource(id: string, fields: z.input<typeof ResourceFields>): Promise<AdminResult> {
  const p = ResourceFields.safeParse(fields);
  if (!Id.safeParse(id).success) return bad("Unknown file.");
  if (!p.success) return bad(p.error.issues[0]?.message);
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db.from("lesson_resources").update(p.data).eq("id", id).select("lesson_id").single();
    if (error || !data) return bad(dbMessage(error));
    await audit(db, actor, "lesson.resource_updated", "lesson_resource", id, p.data);
    const l = await courseOf(db, data.lesson_id);
    if (l) refresh(l.course_id, data.lesson_id);
    return { ok: true };
  });
}

export async function removeResource(id: string): Promise<AdminResult> {
  if (!Id.safeParse(id).success) return bad("Unknown file.");
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db.from("lesson_resources").delete().eq("id", id).select("lesson_id, storage_path, title").single();
    if (error || !data) return bad(dbMessage(error));
    await db.storage.from("lesson-files").remove([data.storage_path]);
    await audit(db, actor, "lesson.resource_removed", "lesson_resource", id, { title: data.title });
    const l = await courseOf(db, data.lesson_id);
    if (l) refresh(l.course_id, data.lesson_id);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Transcript (marked 'edited' so a later caption import never overwrites fixes)
// ---------------------------------------------------------------------------
export async function saveTranscript(lessonId: string, text: string): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success) return bad();
  if (text.length > 500_000) return bad("That transcript is too long.");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.from("lesson_transcripts").upsert({ lesson_id: lessonId, transcript_text: text.trim(), source: "edited", edited_by: actor.id, edited_at: new Date().toISOString() });
    if (error) return bad(dbMessage(error));
    await audit(db, actor, "lesson.transcript_edited", "lesson", lessonId, { length: text.trim().length });
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Reflection prompts (answered prompts can be edited, not deleted: FK restrict)
// ---------------------------------------------------------------------------
const Prompt = z.string().trim().min(1, "Write the prompt.").max(1000);

export async function addPrompt(lessonId: string, prompt: string): Promise<AdminResult> {
  const p = Prompt.safeParse(prompt);
  if (!Id.safeParse(lessonId).success) return bad();
  if (!p.success) return bad(p.error.issues[0]?.message);
  return adminAction(async ({ actor, db }) => {
    const { data: last } = await db.from("reflection_questions").select("position").eq("lesson_id", lessonId).order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("reflection_questions").insert({ lesson_id: lessonId, prompt: p.data, position: (last?.position ?? 0) + 1 }).select("id").single();
    if (error || !data) return bad(dbMessage(error));
    await audit(db, actor, "lesson.prompt_added", "reflection_question", data.id, { lesson_id: lessonId });
    const l = await courseOf(db, lessonId);
    if (l) refresh(l.course_id, lessonId);
    return { ok: true };
  });
}

export async function updatePrompt(id: string, prompt: string): Promise<AdminResult> {
  const p = Prompt.safeParse(prompt);
  if (!Id.safeParse(id).success) return bad("Unknown prompt.");
  if (!p.success) return bad(p.error.issues[0]?.message);
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db.from("reflection_questions").update({ prompt: p.data }).eq("id", id).select("lesson_id").single();
    if (error || !data) return bad(dbMessage(error));
    await audit(db, actor, "lesson.prompt_updated", "reflection_question", id);
    const l = await courseOf(db, data.lesson_id);
    if (l) refresh(l.course_id, data.lesson_id);
    return { ok: true };
  });
}

export async function deletePrompt(id: string): Promise<AdminResult> {
  if (!Id.safeParse(id).success) return bad("Unknown prompt.");
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db.from("reflection_questions").delete().eq("id", id).select("lesson_id").single();
    if (error) return bad(error.code === "23503" ? "Students have already written answers to this prompt, so it can't be deleted. You can reword it instead." : dbMessage(error));
    if (!data) return bad("Unknown prompt.");
    await audit(db, actor, "lesson.prompt_deleted", "reflection_question", id);
    const l = await courseOf(db, data.lesson_id);
    if (l) refresh(l.course_id, data.lesson_id);
    return { ok: true };
  });
}
