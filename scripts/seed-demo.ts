/**
 * Demo content for local development and the Dec 10 demo (staging only).
 * Creates published courses with lessons and reflection prompts, a demo
 * student with two enrollments and some progress, and a demo admin.
 * Idempotent: re-running updates the same rows by slug/email.
 *
 *   npm run seed:demo                       # local stack (.env.local)
 *   SEED_ALLOW_REMOTE=1 npm run seed:demo   # staging, deliberately
 *
 * Never run against production: it creates example.com accounts.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (e.g. via .env.local)");
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);
if (!isLocal && process.env.SEED_ALLOW_REMOTE !== "1") throw new Error("Refusing to seed a remote project without SEED_ALLOW_REMOTE=1");

const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

type SeedCourse = {
  slug: string; title: string; subtitle: string; description: string; theme: string; price: number; featured?: boolean;
  lessons: { title: string; minutes: number; description: string; prompts?: string[]; preview?: boolean }[];
};

const courses: SeedCourse[] = [
  {
    slug: "the-life-of-faith", title: "The Life of Faith", subtitle: "Walking with God when the way is unclear", theme: "gold", price: 4900, featured: true,
    description: "Eight lessons on what faith is, how it grows, and how to live it out in ordinary days. Drawn from Hebrews 11 and the lives of the patriarchs.",
    lessons: [
      { title: "What Faith Is", minutes: 32, preview: true, description: "Hebrews 11:1 and the substance of things hoped for.", prompts: ["Where are you being asked to trust God without seeing the outcome?"] },
      { title: "Faith That Pleases God", minutes: 28, description: "Enoch walked with God.", prompts: ["What would 'walking with God' look like in your week?"] },
      { title: "Faith That Builds", minutes: 35, description: "Noah and obedience over a long season." },
      { title: "The Nature of Faith", minutes: 41, description: "Abraham went out, not knowing where he was going.", prompts: ["What has God asked you to leave behind?", "What promise are you holding onto?"] },
      { title: "Faith That Waits", minutes: 30, description: "Sarah and the God who keeps His word." },
      { title: "Faith That Lets Go", minutes: 38, description: "Isaac on the altar." },
      { title: "Faith That Blesses", minutes: 26, description: "Jacob and Joseph looking ahead." },
      { title: "Faith That Finishes", minutes: 44, description: "The great cloud of witnesses.", prompts: ["Who has run ahead of you in faith, and what did they teach you?"] },
    ],
  },
  {
    slug: "the-heart-of-prayer", title: "The Heart of Prayer", subtitle: "Learning to pray like Jesus taught", theme: "rose", price: 3900,
    description: "A six-lesson walk through the Lord's Prayer, line by line, with practical rhythms for daily prayer.",
    lessons: [
      { title: "Our Father", minutes: 29, preview: true, description: "Prayer begins with relationship." },
      { title: "Hallowed Be Your Name", minutes: 31, description: "Worship before requests." },
      { title: "Your Kingdom Come", minutes: 33, description: "Praying God's priorities." },
      { title: "Daily Bread", minutes: 27, description: "Dependence, one day at a time." },
      { title: "Forgive Us", minutes: 36, description: "Receiving and extending grace." },
      { title: "Deliver Us", minutes: 30, description: "Prayer as spiritual battle." },
    ],
  },
  {
    slug: "shepherd-king", title: "Shepherd King", subtitle: "Lessons from the life of David", theme: "sage", price: 5900,
    description: "From the sheepfold to the throne: courage, failure, repentance and worship in the life of David.",
    lessons: [
      { title: "Chosen in the Field", minutes: 34, preview: true, description: "1 Samuel 16." },
      { title: "The Giant and the Stone", minutes: 39, description: "Courage that comes from history with God." },
      { title: "Waiting in the Wilderness", minutes: 42, description: "Refusing to take the throne early." },
      { title: "A Broken and Contrite Heart", minutes: 37, description: "Psalm 51." },
      { title: "A Song for Every Season", minutes: 33, description: "The Psalms as a school of prayer." },
    ],
  },
  {
    slug: "foundations", title: "Foundations", subtitle: "The essentials of following Jesus", theme: "olive", price: 2900,
    description: "Seven short lessons for new believers and anyone who wants to rebuild on solid ground.",
    lessons: [
      { title: "Grace", minutes: 22, preview: true, description: "Salvation as a gift." },
      { title: "The Word", minutes: 24, description: "Reading Scripture for life." },
      { title: "Prayer", minutes: 21, description: "Talking with God." },
      { title: "Church", minutes: 23, description: "Why we need each other." },
      { title: "Baptism", minutes: 19, description: "An outward sign of an inward change." },
      { title: "Generosity", minutes: 20, description: "Open hands." },
      { title: "Witness", minutes: 25, description: "Sharing what you've received." },
    ],
  },
];

async function ensureUser(email: string, fullName: string): Promise<string> {
  const { data: existing } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  await db.from("profiles").update({ full_name: fullName }).eq("id", data.user.id);
  return data.user.id;
}

async function main() {
  const courseIds: Record<string, string> = {};
  const lessonIds: Record<string, string[]> = {};

  for (const [i, c] of courses.entries()) {
    const fields = { slug: c.slug, title: c.title, subtitle: c.subtitle, description: c.description, cover_theme: c.theme, price_cents: c.price, is_featured: !!c.featured, sort_order: i };
    // New courses start as drafts (lessons are added before publishing). Existing ones keep their
    // status: an enrolled course may not go back to draft (courses_protect_enrolled).
    const { data: found } = await db.from("courses").select("id").eq("slug", c.slug).maybeSingle();
    const { data: course, error } = found
      ? await db.from("courses").update(fields).eq("id", found.id).select("id").single()
      : await db.from("courses").insert({ ...fields, status: "draft" }).select("id").single();
    if (error || !course) throw error;
    courseIds[c.slug] = course.id;

    const { data: existing } = await db.from("lessons").select("id, position").eq("course_id", course.id).order("position");
    const ids: string[] = [];
    for (const [p, l] of c.lessons.entries()) {
      const row = { course_id: course.id, position: p + 1, title: l.title, description: l.description, duration_seconds: l.minutes * 60, is_free_preview: !!l.preview, published: true };
      const prev = existing?.find((e) => e.position === p + 1);
      const { data: lesson, error: le } = prev
        ? await db.from("lessons").update(row).eq("id", prev.id).select("id").single()
        : await db.from("lessons").insert(row).select("id").single();
      if (le || !lesson) throw le;
      ids.push(lesson.id);
      if (l.prompts?.length) {
        // Answered prompts can't be deleted (FK restrict), so only add them once.
        const { count } = await db.from("reflection_questions").select("id", { count: "exact", head: true }).eq("lesson_id", lesson.id);
        if (!count) await db.from("reflection_questions").insert(l.prompts.map((prompt, k) => ({ lesson_id: lesson.id, prompt, position: k + 1 })));
      }
    }
    lessonIds[c.slug] = ids;
    const { error: pe } = await db.from("courses").update({ status: "published" }).eq("id", course.id);
    if (pe) throw pe;
  }

  const adminId = await ensureUser("admin@example.com", "Demo Admin");
  await db.from("profiles").update({ role: "admin" }).eq("id", adminId);
  const studentId = await ensureUser("student@example.com", "Ruth Example");

  for (const slug of ["the-life-of-faith", "the-heart-of-prayer", "foundations"]) {
    // One active enrollment per (user, course) is a partial unique index, so check first.
    const { data: has } = await db.from("enrollments").select("id").eq("user_id", studentId).eq("course_id", courseIds[slug]!).is("revoked_at", null).maybeSingle();
    if (has) continue;
    const { error } = await db.from("enrollments").insert({ user_id: studentId, course_id: courseIds[slug]!, source: "complimentary", granted_by: adminId, note: "demo seed" });
    if (error) throw error;
  }

  const faith = lessonIds["the-life-of-faith"]!;
  const progress = [
    ...faith.slice(0, 3).map((id) => ({ user_id: studentId, lesson_id: id, completed_at: new Date().toISOString(), completed_via: "watched", last_position_seconds: 0, max_position_seconds: 1800, watched_seconds: 1800 })),
    { user_id: studentId, lesson_id: faith[3]!, last_position_seconds: 754, max_position_seconds: 754, watched_seconds: 754 },
    { user_id: studentId, lesson_id: lessonIds["foundations"]![0]!, completed_at: new Date(Date.now() - 864e5).toISOString(), completed_via: "watched", last_position_seconds: 0, max_position_seconds: 1320, watched_seconds: 1320 },
  ];
  const { error: pe } = await db.from("lesson_progress").upsert(progress, { onConflict: "user_id,lesson_id" });
  if (pe) throw pe;

  // Demo audio for The Life of Faith lessons 3–5 (others show "Audio-only version not available.").
  // Generated locally with ffmpeg (a soft drone) at each lesson's length; skipped without ffmpeg.
  const faithCourse = courses.find((c) => c.slug === "the-life-of-faith")!;
  let audioCount = 0;
  for (const n of [3, 4, 5]) {
    const secs = faithCourse.lessons[n - 1]!.minutes * 60;
    const file = demoAudio(secs);
    if (!file) break;
    const lessonId = faith[n - 1]!;
    const path = `${lessonId}/demo.m4a`;
    const { error: ue } = await db.storage.from("lesson-audio").upload(path, readFileSync(file), { contentType: "audio/mp4", upsert: true });
    if (ue) throw ue;
    const { error: me } = await db.from("lesson_media").upsert({ lesson_id: lessonId, audio_path: path, audio_duration_seconds: secs }, { onConflict: "lesson_id" });
    if (me) throw me;
    audioCount += 1;
  }

  console.log(`Demo audio: ${audioCount ? `${audioCount} lessons` : "skipped (ffmpeg not found)"}.`);
  console.log(`Seeded ${courses.length} courses, admin@example.com (admin), student@example.com (3 enrollments).`);
}

function demoAudio(seconds: number): string | null {
  const dir = "supabase/.temp/demo-audio";
  const file = `${dir}/drone-${seconds}.m4a`;
  if (existsSync(file)) return file;
  try {
    mkdirSync(dir, { recursive: true });
    const expr = "0.07*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*0.07*t))+0.045*sin(2*PI*277.18*t)*(0.6+0.4*sin(2*PI*0.05*t+1))+0.035*sin(2*PI*329.63*t)";
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc=${expr}:s=22050:d=${seconds}`, "-ac", "1", "-c:a", "aac", "-b:a", "32k", file], { stdio: "inherit" });
    return file;
  } catch {
    return null;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
