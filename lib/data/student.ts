import "server-only";
import { cache } from "react";
import type { CoverTheme } from "@/components/course/course-art";
import { createClient } from "@/lib/supabase/server";
import { coverUrl } from "@/lib/storage";

export type LibraryCourse = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  theme: CoverTheme;
  imageUrl: string | null;
  status: "draft" | "published" | "archived";
  totalLessons: number;
  completedLessons: number;
  progress: number; // 0-100
  suspended: boolean;
  nextLessonId: string | null;
  lastActivity: string | null;
};

/**
 * Courses the student has (active or suspended) enrollments for, each once,
 * with progress over PUBLISHED lessons. Reads as the student (RLS applies).
 */
export const getLibrary = cache(async (userId: string): Promise<LibraryCourse[]> => {
  const supabase = await createClient();
  const { data: enrollments } = await supabase
    .from("enrollments")
    .select("course_id, suspended_at, created_at, courses(id, slug, title, subtitle, cover_theme, cover_image_path, status)")
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (!enrollments?.length) return [];

  const courseIds = enrollments.map((e) => e.course_id);
  const [{ data: lessons }, { data: progress }] = await Promise.all([
    supabase.from("lessons").select("id, course_id, position").in("course_id", courseIds).eq("published", true).order("position"),
    supabase.from("lesson_progress").select("lesson_id, completed_at, updated_at").eq("user_id", userId),
  ]);
  const prog = new Map((progress ?? []).map((p) => [p.lesson_id, p]));

  const result: LibraryCourse[] = [];
  for (const e of enrollments) {
    const c = e.courses;
    if (!c) continue;
    const ls = (lessons ?? []).filter((l) => l.course_id === c.id);
    const done = ls.filter((l) => prog.get(l.id)?.completed_at).length;
    const next = ls.find((l) => !prog.get(l.id)?.completed_at) ?? ls[0];
    const last = ls.map((l) => prog.get(l.id)?.updated_at).filter(Boolean).sort().at(-1) ?? null;
    result.push({
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      theme: c.cover_theme as CoverTheme,
      imageUrl: coverUrl(c.cover_image_path),
      status: c.status,
      totalLessons: ls.length,
      completedLessons: done,
      progress: ls.length ? Math.round((100 * done) / ls.length) : 0,
      suspended: !!e.suspended_at,
      nextLessonId: next?.id ?? null,
      lastActivity: last ?? e.created_at,
    });
  }
  return result.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
});

export type StudyStats = { lessonsCompleted: number; hoursStudied: number };

export const getStudyStats = cache(async (userId: string): Promise<StudyStats> => {
  const supabase = await createClient();
  const { data } = await supabase.from("lesson_progress").select("completed_at, watched_seconds").eq("user_id", userId);
  const rows = data ?? [];
  return {
    lessonsCompleted: rows.filter((r) => r.completed_at).length,
    hoursStudied: Math.round((rows.reduce((s, r) => s + r.watched_seconds, 0) / 3600) * 10) / 10,
  };
});

export type ContinueItem = {
  course: LibraryCourse;
  lessonId: string;
  lessonTitle: string;
  lessonNumber: number;
  positionSeconds: number;
};

/**
 * The lesson to resume: the most recently touched lesson that was started but
 * not finished (in a course the student can use); otherwise the next unfinished
 * lesson in the most recently active course.
 */
export const getContinue = cache(async (userId: string): Promise<ContinueItem | null> => {
  const library = (await getLibrary(userId)).filter((c) => !c.suspended && c.totalLessons > 0);
  if (!library.length) return null;
  const supabase = await createClient();
  const byId = new Map(library.map((c) => [c.id, c]));

  const { data: recent } = await supabase
    .from("lesson_progress")
    .select("lesson_id, completed_at, last_position_seconds, updated_at, lessons!inner(course_id, published)")
    .eq("user_id", userId)
    .is("completed_at", null)
    .gt("last_position_seconds", 0)
    .eq("lessons.published", true)
    .order("updated_at", { ascending: false })
    .limit(10);
  const resume = (recent ?? []).find((r) => byId.has(r.lessons.course_id));

  const course = resume ? byId.get(resume.lessons.course_id)! : library.find((c) => c.progress < 100) ?? library[0]!;
  const { data: lessons } = await supabase
    .from("lessons").select("id, title, position").eq("course_id", course.id).eq("published", true).order("position");
  const list = lessons ?? [];
  const targetId = resume?.lesson_id ?? course.nextLessonId;
  const index = list.findIndex((l) => l.id === targetId);
  const target = list[index] ?? list[0];
  if (!target) return null;
  return {
    course,
    lessonId: target.id,
    lessonTitle: target.title,
    lessonNumber: (index >= 0 ? index : 0) + 1,
    positionSeconds: resume && resume.lesson_id === target.id ? resume.last_position_seconds : 0,
  };
});
