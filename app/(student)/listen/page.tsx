import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseArt } from "@/components/course/course-art";
import { TurntablePlayer } from "@/components/listen/turntable-player";
import { buttonClass, PlayIcon } from "@/components/ui/button";
import { HeadphonesIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { getListenLesson } from "@/lib/data/learn";
import { getContinue, getLibrary } from "@/lib/data/student";
import { clock } from "@/lib/format";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Listen" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ListenPage({ searchParams }: { searchParams: Promise<{ course?: string; lesson?: string }> }) {
  const { course: slug, lesson: lessonId } = await searchParams;
  const qs = new URLSearchParams();
  if (slug) qs.set("course", slug);
  if (lessonId) qs.set("lesson", lessonId);
  const user = await requireUser(`/listen${qs.size ? `?${qs}` : ""}`);

  if (slug && lessonId) {
    if (!UUID.test(lessonId)) notFound();
    const data = await getListenLesson(slug, lessonId, user.id);
    if (!data) notFound();
    const { course, lesson } = data;
    return (
      <TurntablePlayer
        key={course.id}
        course={{ slug: course.slug, title: course.title, theme: course.theme, imageUrl: course.imageUrl }}
        outline={course.lessons.map((l) => ({ id: l.id, number: l.number, title: l.title, open: course.hasAccess || l.isFreePreview }))}
        initial={lesson}
      />
    );
  }

  // Listening library: courses on the shelf and which lessons have audio.
  const [library, cont] = await Promise.all([getLibrary(user.id), getContinue(user.id)]);
  const active = library.filter((c) => !c.suspended);
  const supabase = await createClient();
  const { data: lessons } = active.length
    ? await supabase.from("lessons").select("id, course_id, title, position, duration_seconds").in("course_id", active.map((c) => c.id)).eq("published", true).order("position")
    : { data: [] };
  // lesson_media is admin-only under RLS; read only the yes/no "has audio" for lessons the student can already list.
  const { data: media } = lessons?.length
    ? await adminClient().from("lesson_media").select("lesson_id, audio_duration_seconds").in("lesson_id", lessons.map((l) => l.id)).not("audio_path", "is", null)
    : { data: [] };
  const audio = new Map((media ?? []).map((m) => [m.lesson_id, m.audio_duration_seconds]));

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-16 sm:px-10">
      <h1 className="text-[clamp(3.2rem,10vw,7.5rem)] font-extrabold tracking-[-0.055em]">Listen</h1>
      <p className="mt-3 max-w-2xl text-[1.15rem] text-muted">Every lesson with an audio version plays here — in the car, on a walk, with your screen off. Your place is shared with the video.</p>

      {cont && (
        <Link href={`/listen?course=${cont.course.slug}&lesson=${cont.lessonId}`}
          className={`cover-${cont.course.theme} group relative isolate mt-10 flex flex-col items-start gap-5 overflow-hidden rounded-[var(--radius-panel)] p-6 text-[var(--ink-on)] shadow-[var(--shadow-book)] sm:flex-row sm:items-center sm:gap-6 sm:p-8`}>
          <span className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_20%_15%,var(--sky-a)_0%,var(--sky-b)_45%,var(--hill-a)_100%)]" />
          <span className="relative grid size-24 shrink-0 place-items-center rounded-full bg-[#0d0c0b] shadow-xl sm:size-32">
            <span className="size-[38%] overflow-hidden rounded-full"><CourseArt title="" slug={cont.course.slug} theme={cont.course.theme} showTitle={false} className="size-full" /></span>
          </span>
          <span className="min-w-0">
            <span className="eyebrow block opacity-80">Continue listening</span>
            <span className="font-display mt-2 block text-[clamp(1.6rem,4vw,2.6rem)] leading-tight font-extrabold">{cont.lessonTitle}</span>
            <span className="mt-1 block font-bold opacity-80">{cont.course.title} · Lesson {cont.lessonNumber}</span>
          </span>
          <span className="ml-auto hidden sm:block"><span className={buttonClass("primary", "lg")}><PlayIcon />Play</span></span>
        </Link>
      )}

      <div className="mt-14 space-y-12">
        {active.map((c) => {
          const ls = (lessons ?? []).filter((l) => l.course_id === c.id);
          if (!ls.length) return null;
          if (!ls.some((l) => audio.has(l.id))) {
            return (
              <section key={c.id} aria-labelledby={`c-${c.id}`} className="card flex flex-wrap items-center justify-between gap-4 p-6">
                <div>
                  <h2 id={`c-${c.id}`} className="text-[1.6rem] font-extrabold">{c.title}</h2>
                  <p className="mt-1 text-muted">Audio-only version not available for this course yet.</p>
                </div>
                <Link href={`/learn/${c.slug}`} className={buttonClass("secondary", "md")}>Watch the lessons</Link>
              </section>
            );
          }
          return (
            <section key={c.id} aria-labelledby={`c-${c.id}`}>
              <h2 id={`c-${c.id}`} className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">{c.title}</h2>
              <ol className="card mt-4 divide-y divide-line overflow-hidden">
                {ls.map((l, i) => {
                  const has = audio.has(l.id);
                  const secs = audio.get(l.id) ?? l.duration_seconds;
                  return (
                    <li key={l.id}>
                      <Link href={`/listen?course=${c.slug}&lesson=${l.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-cream/60 sm:px-6">
                        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${has ? "bg-ink text-paper" : "bg-cream text-muted"}`}><HeadphonesIcon className="size-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{i + 1}. {l.title}</span>
                          <span className="text-[0.95rem] text-muted">{has ? (secs ? clock(secs) : "Audio") : "Audio-only version not available."}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        {!active.length && (
          <div className="card p-10">
            <p className="text-[1.2rem]">When you enroll in a course, its audio lessons appear here.</p>
            <Link href="/courses" className={buttonClass("primary", "lg", "mt-6")}>Browse courses</Link>
          </div>
        )}
      </div>
    </div>
  );
}
