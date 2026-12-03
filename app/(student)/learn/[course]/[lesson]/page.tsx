import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseArt } from "@/components/course/course-art";
import { LessonList } from "@/components/learn/lesson-list";
import { CompleteToggle } from "@/components/lesson/complete-toggle";
import { LessonVideo } from "@/components/lesson/lesson-video";
import { Questions, type QA } from "@/components/lesson/questions";
import { Quiz } from "@/components/lesson/quiz";
import { Reflection } from "@/components/lesson/reflection";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon, DownloadIcon, HeadphonesIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { canViewLesson, getLessonExtras, getLessonMedia, getLessonQuiz, getStudentCourse } from "@/lib/data/learn";
import { clock } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Params = { params: Promise<{ course: string; lesson: string }> };

export const metadata: Metadata = { title: "Lesson" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LessonPage({ params }: Params) {
  const { course: slug, lesson: lessonId } = await params;
  const user = await requireUser(`/learn/${slug}/${lessonId}`);
  if (!UUID.test(lessonId)) notFound();
  const course = await getStudentCourse(slug, user.id);
  if (!course) notFound();
  const lesson = course.lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();
  if (!(await canViewLesson(user.id, lesson.id))) redirect(`/courses/${course.slug}`);

  const supabase = await createClient();
  const [media, extras, { data: qa }, quiz] = await Promise.all([
    getLessonMedia(lesson.id, { startAt: lesson.completed ? 0 : lesson.positionSeconds, durationSeconds: lesson.durationSeconds }),
    getLessonExtras(lesson.id, user.id),
    supabase.rpc("lesson_questions", { p_lesson: lesson.id }),
    getLessonQuiz(lesson.id, user.id),
  ]);
  const questions: QA[] = (qa ?? []).map((q) => ({
    id: q.id,
    body: q.body,
    isPublic: q.is_public,
    isMine: q.is_mine,
    status: q.status,
    createdAt: q.created_at,
    answers: ((q.answers as { body: string; author_label: string; created_at: string }[]) ?? []).map((a) => ({ body: a.body, authorLabel: a.author_label, createdAt: a.created_at })),
  }));

  const idx = course.lessons.findIndex((l) => l.id === lesson.id);
  const prev = course.lessons[idx - 1];
  const next = course.lessons[idx + 1];
  const canOpen = (l?: typeof lesson) => !!l && (course.hasAccess || l.isFreePreview);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-2 pb-16 sm:px-10">
      <nav aria-label="Breadcrumb" className="mb-5 px-2 text-[1rem] text-muted sm:px-0">
        <Link href={`/learn/${course.slug}`} className="font-bold hover:underline">{course.title}</Link> <span aria-hidden="true">/</span> Lesson {lesson.number}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          {/* Player */}
          <div className="overflow-hidden rounded-[1.5rem] bg-panel shadow-[var(--shadow-book)] sm:rounded-[var(--radius-panel)]">
            {media.video.embedSrc ? (
              <LessonVideo lessonId={lesson.id} src={media.video.embedSrc} title={`${lesson.title} video`} completed={lesson.completed} />
            ) : (
              <div className="relative aspect-video">
                <CourseArt title="" slug={`${course.slug}-${lesson.number}`} theme={course.theme} showTitle={false} className="absolute inset-0 opacity-70" />
                <div className="absolute inset-0 grid place-items-center bg-black/35 p-6 text-center">
                  <p className="max-w-md text-[1.15rem] font-bold text-paper">
                    {media.video.status === "processing" || media.video.status === "uploading"
                      ? "This lesson's video is being prepared. Please check back shortly."
                      : media.audio
                        ? "This lesson is available to listen to."
                        : "This lesson's video isn't available yet."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Title + actions */}
          <div className="mt-7 px-2 sm:px-0">
            <p className="eyebrow text-muted">Lesson {lesson.number} of {course.lessons.length}{lesson.durationSeconds ? ` · ${clock(lesson.durationSeconds)}` : ""}</p>
            <h1 className="mt-2 text-[clamp(2.1rem,5vw,3.6rem)] font-extrabold">{lesson.title}</h1>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {course.hasAccess && <CompleteToggle lessonId={lesson.id} completed={lesson.completed} />}
              {media.audio ? (
                <Link href={`/listen?course=${course.slug}&lesson=${lesson.id}`} className={buttonClass("secondary", "md")}>
                  <HeadphonesIcon className="size-5" />Listen instead
                </Link>
              ) : (
                <p className="inline-flex min-h-12 items-center gap-2 rounded-full px-2 text-[1rem] text-muted">
                  <HeadphonesIcon className="size-5" />Audio-only version not available.
                </p>
              )}
            </div>
            {lesson.description && <p className="mt-6 max-w-3xl whitespace-pre-line text-[1.15rem] text-ink-soft">{lesson.description}</p>}
          </div>

          {/* Prev / next */}
          <div className="mt-8 grid gap-3 px-2 sm:grid-cols-2 sm:px-0">
            {canOpen(prev) ? (
              <Link href={`/learn/${course.slug}/${prev!.id}`} className="card flex min-h-16 flex-col justify-center px-5 py-3 hover:bg-paper">
                <span className="text-[0.9rem] font-bold text-muted">Previous</span><span className="font-bold">{prev!.title}</span>
              </Link>
            ) : <span />}
            {canOpen(next) && (
              <Link href={`/learn/${course.slug}/${next!.id}`} className="flex min-h-16 items-center justify-between gap-3 rounded-[var(--radius-card)] bg-ink px-5 py-3 text-paper hover:bg-ink-soft sm:text-right">
                <span className="flex flex-col sm:ml-auto"><span className="text-[0.9rem] font-bold text-on-panel-muted">Next lesson</span><span className="font-bold">{next!.title}</span></span>
                <ArrowRightIcon className="size-6 shrink-0" />
              </Link>
            )}
          </div>

          {extras.reflections.length > 0 && (
            <section aria-labelledby="reflect-h" className="mt-14 px-2 sm:px-0">
              <h2 id="reflect-h" className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">Reflect</h2>
              <div className="mt-5 space-y-4">
                {extras.reflections.map((r, i) => <Reflection key={r.id} id={r.id} prompt={r.prompt} initial={r.response} index={i + 1} />)}
              </div>
            </section>
          )}

          {quiz && (
            <section aria-labelledby="quiz-h" className="mt-14 px-2 sm:px-0">
              <h2 id="quiz-h" className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">{quiz.title}</h2>
              <p className="mt-2 mb-5 text-muted">Optional. A few questions to help the lesson settle; it doesn&rsquo;t affect your progress.</p>
              <Quiz quiz={quiz} />
            </section>
          )}

          {extras.resources.length > 0 && (
            <section aria-labelledby="files-h" className="mt-14 px-2 sm:px-0">
              <h2 id="files-h" className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">Notes &amp; downloads</h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {extras.resources.map((r) => (
                  <li key={r.id}>
                    <a href={`/api/resources/${r.id}`} className="card flex min-h-16 items-center gap-4 px-5 py-4 hover:bg-paper">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-paper"><DownloadIcon /></span>
                      <span className="min-w-0"><span className="block font-bold">{r.title}</span>
                        <span className="text-[0.95rem] text-muted">PDF{r.sizeBytes ? ` · ${Math.max(1, Math.round(r.sizeBytes / 1024 / 102.4) / 10)} MB` : ""}</span></span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {extras.transcript && (
            <section aria-labelledby="transcript-h" className="mt-14 px-2 sm:px-0">
              <details className="card group p-6">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4">
                  <h2 id="transcript-h" className="text-[1.6rem] font-extrabold">Transcript</h2>
                  <span className="text-[1rem] font-bold underline underline-offset-4 group-open:hidden">Show</span>
                  <span className="hidden text-[1rem] font-bold underline underline-offset-4 group-open:inline">Hide</span>
                </summary>
                <div className="mt-4 max-h-[32rem] overflow-y-auto whitespace-pre-line pr-2 text-[1.05rem] leading-[1.8] text-ink-soft">{extras.transcript}</div>
              </details>
            </section>
          )}

          {course.hasAccess && (
            <section aria-labelledby="qa-h" className="mt-14 px-2 sm:px-0">
              <h2 id="qa-h" className="mb-5 text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">Questions</h2>
              <Questions lessonId={lesson.id} items={questions} />
            </section>
          )}
        </div>

        <aside aria-label="Lessons in this course" className="lg:sticky lg:top-28 lg:self-start">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
              <p className="font-display text-[1.25rem] font-extrabold">{course.title}</p>
              <p className="tabular text-[0.95rem] font-bold text-muted">{course.progress}%</p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              <LessonList courseSlug={course.slug} lessons={course.lessons} hasAccess={course.hasAccess} currentId={lesson.id} compact />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
