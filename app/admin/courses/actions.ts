"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminAction, audit, dbMessage, type AdminResult } from "@/lib/admin";
import { bunnyConfigured, deleteVideo } from "@/lib/bunny";
import { ensureCatalog, syncProductDetails } from "@/lib/payments/catalog";
import { MIN_PRICE_CENTS, canSell } from "@/lib/stripe";
import { slugify } from "@/lib/slug";
import { reportError } from "@/lib/observability";

const THEMES = ["gold", "rose", "sage", "olive", "dusk"] as const;

export async function createCourse(formData: FormData): Promise<AdminResult> {
  const title = String(formData.get("title") ?? "").trim();
  if (!title || title.length > 200) return { ok: false, error: "Give the course a title (up to 200 characters)." };
  const res = await adminAction<string>(async ({ actor, db }) => {
    let slug = slugify(title);
    for (let i = 2; i < 50; i += 1) {
      const { data } = await db.from("courses").select("id").eq("slug", slug).maybeSingle();
      if (!data) break;
      slug = `${slugify(title)}-${i}`;
    }
    const { data: max } = await db.from("courses").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("courses").insert({ title, slug, status: "draft", sort_order: (max?.sort_order ?? 0) + 1 }).select("id").single();
    if (error || !data) return { ok: false, error: dbMessage(error) };
    await audit(db, actor, "course.create", "course", data.id, { title, slug });
    return { ok: true, data: data.id };
  });
  if (!res.ok) return res;
  redirect(`/admin/courses/${res.data}`);
}

const CourseFields = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes.").max(80),
  subtitle: z.string().trim().max(300),
  description: z.string().trim().max(10000),
  price: z.string().trim().regex(/^\d{1,5}(\.\d{1,2})?$/, "Enter a price like 49 or 49.99."),
  cover_theme: z.enum(THEMES),
  is_featured: z.boolean(),
  brand_color: z.union([z.literal(""), z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Pick a colour like #52241a.")]),
});

export async function updateCourse(input: z.input<typeof CourseFields>): Promise<AdminResult> {
  const parsed = CourseFields.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { id, price, ...rest } = parsed.data;
  return adminAction(async ({ actor, db }) => {
    const { data: before } = await db.from("courses").select("price_cents, slug, title").eq("id", id).single();
    const price_cents = Math.round(Number(price) * 100);
    const { data: cur } = await db.from("courses").select("status").eq("id", id).single();
    if (cur?.status === "published" && price_cents < MIN_PRICE_CENTS) return { ok: false, error: "A published course needs a price of at least $1." };
    const { error } = await db.from("courses").update({ ...rest, subtitle: rest.subtitle || null, description: rest.description || null, brand_color: rest.brand_color || null, price_cents }).eq("id", id);
    if (error) return { ok: false, error: dbMessage(error) };
    await audit(db, actor, "course.update", "course", id, { ...rest, price_cents, previous_price_cents: before?.price_cents });
    // Keep Stripe in step (new Price on a price change; name on a title change). Checkout re-checks too.
    // Only once selling is fully set up (canSell): before that, checkout creates the catalog on first sale.
    if (canSell() && cur?.status === "published") {
      try {
        if (before?.price_cents !== price_cents) await ensureCatalog(db, id);
        else if (before?.title !== rest.title) await syncProductDetails(db, id);
      } catch (e) {
        reportError("stripe catalog", e);
        return { ok: false, error: "Saved, but Stripe couldn't be updated. Checkout will retry automatically; you can also save again." };
      }
    }
    revalidatePath(`/admin/courses/${id}`);
    return { ok: true };
  });
}

export async function setCourseStatus(id: string, status: "draft" | "published" | "archived"): Promise<AdminResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Unknown course." };
  return adminAction(async ({ actor, db }) => {
    if (status === "published") {
      const { count } = await db.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", id).eq("published", true);
      if (!count) return { ok: false, error: "Publish at least one lesson before publishing the course." };
      const { data: c } = await db.from("courses").select("price_cents").eq("id", id).single();
      if ((c?.price_cents ?? 0) < MIN_PRICE_CENTS) return { ok: false, error: "Set a price of at least $1 before publishing. To give a course for free, publish it with a price and grant access from Students." };
      if (canSell()) {
        try {
          await ensureCatalog(db, id);
        } catch (e) {
          reportError("stripe catalog", e);
          return { ok: false, error: "Couldn't set up the price in Stripe. Please try again." };
        }
      }
    }
    const now = new Date().toISOString();
    const patch =
      status === "published" ? { status, published_at: now, archived_at: null } : status === "archived" ? { status, archived_at: now } : { status, archived_at: null };
    const { error } = await db.from("courses").update(patch).eq("id", id);
    if (error) return { ok: false, error: dbMessage(error) };
    await audit(db, actor, `course.${status === "published" ? "publish" : status === "archived" ? "archive" : "unpublish"}`, "course", id);
    revalidatePath(`/admin/courses/${id}`);
    revalidatePath("/admin/courses");
    return { ok: true };
  });
}

/** Which artwork slot: the front cover, the spine, or the back cover of the printed book. */
export type CoverKind = "front" | "spine" | "back";
const COVER_COLUMN = { front: "cover_image_path", spine: "cover_spine_path", back: "cover_back_path" } as const;

/** Signed upload into the public covers bucket; the browser uploads, then calls setCover. */
export async function coverUploadUrl(id: string, contentType: string): Promise<AdminResult<{ path: string; token: string }>> {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[contentType];
  if (!ext || !z.uuid().safeParse(id).success) return { ok: false, error: "Upload a JPG, PNG or WebP image." };
  return adminAction(async ({ db }) => {
    const path = `${id}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await db.storage.from("covers").createSignedUploadUrl(path);
    if (error || !data) return { ok: false, error: "Couldn't start the upload." };
    return { ok: true, data: { path, token: data.token } };
  });
}

export async function setCover(id: string, path: string | null, kind: CoverKind = "front"): Promise<AdminResult> {
  if (!z.uuid().safeParse(id).success || !(kind in COVER_COLUMN) || (path !== null && !path.startsWith(`${id}/`))) return { ok: false, error: "Invalid cover." };
  const column = COVER_COLUMN[kind];
  return adminAction(async ({ actor, db }) => {
    const { data: before } = await db.from("courses").select("cover_image_path, cover_spine_path, cover_back_path").eq("id", id).single();
    const previous = before?.[column] ?? null;
    const { error } = await db.from("courses").update({ [column]: path } as { [K in typeof column]?: string | null }).eq("id", id);
    if (error) return { ok: false, error: dbMessage(error) };
    if (previous && previous !== path) await db.storage.from("covers").remove([previous]);
    const verb = kind === "front" ? "cover" : kind;
    await audit(db, actor, path ? `course.${verb}_set` : `course.${verb}_removed`, "course", id, { path });
    revalidatePath(`/admin/courses/${id}`);
    return { ok: true };
  });
}

export async function createLesson(courseId: string, title: string): Promise<AdminResult<string>> {
  const t = title.trim();
  if (!z.uuid().safeParse(courseId).success || !t || t.length > 200) return { ok: false, error: "Give the lesson a title." };
  return adminAction(async ({ actor, db }) => {
    const { data: last } = await db.from("lessons").select("position").eq("course_id", courseId).order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("lessons").insert({ course_id: courseId, title: t, position: (last?.position ?? 0) + 1, published: false }).select("id").single();
    if (error || !data) return { ok: false, error: dbMessage(error) };
    await db.from("lesson_media").insert({ lesson_id: data.id });
    await audit(db, actor, "lesson.create", "lesson", data.id, { course_id: courseId, title: t });
    revalidatePath(`/admin/courses/${courseId}`);
    return { ok: true, data: data.id };
  });
}

export async function reorderLessons(courseId: string, lessonIds: string[]): Promise<AdminResult> {
  if (!z.uuid().safeParse(courseId).success || !z.array(z.uuid()).safeParse(lessonIds).success) return { ok: false, error: "Invalid order." };
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("reorder_lessons", { p_actor: actor.id, p_course: courseId, p_lesson_ids: lessonIds });
    if (error) return { ok: false, error: error.message.includes("does not match") ? "The lesson list changed. Reload and try again." : dbMessage(error) };
    revalidatePath(`/admin/courses/${courseId}`);
    return { ok: true };
  });
}

/**
 * Delete a draft course with no history. Orders, enrollments, certificates and
 * lesson progress all restrict the delete in the database, so a course anyone
 * has bought or studied can only be archived.
 */
export async function deleteCourse(id: string): Promise<AdminResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Unknown course." };
  const res = await adminAction(async ({ actor, db }) => {
    const { data: c } = await db.from("courses").select("status, title, cover_image_path").eq("id", id).maybeSingle();
    if (!c) return { ok: false, error: "Unknown course." };
    if (c.status !== "draft") return { ok: false, error: "Only draft courses can be deleted. Archive it instead." };
    const { data: lessons } = await db.from("lessons").select("id, lesson_media(bunny_video_id, audio_path), lesson_resources(storage_path)").eq("course_id", id);
    const { error } = await db.from("courses").delete().eq("id", id);
    if (error) return { ok: false, error: error.code === "23503" ? "People have bought or studied this course, so it can't be deleted. Archive it instead." : dbMessage(error) };
    const audio = (lessons ?? []).map((l) => l.lesson_media?.audio_path).filter((p): p is string => !!p);
    const files = (lessons ?? []).flatMap((l) => l.lesson_resources.map((r) => r.storage_path));
    const videos = (lessons ?? []).map((l) => l.lesson_media?.bunny_video_id).filter((v): v is string => !!v);
    if (audio.length) await db.storage.from("lesson-audio").remove(audio);
    if (files.length) await db.storage.from("lesson-files").remove(files);
    if (c.cover_image_path) await db.storage.from("covers").remove([c.cover_image_path]);
    if (videos.length && bunnyConfigured()) await Promise.all(videos.map((v) => deleteVideo(v).catch(() => {})));
    await audit(db, actor, "course.delete", "course", id, { title: c.title });
    revalidatePath("/admin/courses");
    return { ok: true };
  });
  if (!res.ok) return res;
  redirect("/admin/courses");
}
