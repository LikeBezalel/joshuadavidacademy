import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Book } from "@/components/course/book";
import { LessonList } from "@/components/learn/lesson-list";
import { buttonClass, PlayIcon } from "@/components/ui/button";
import { HeadphonesIcon } from "@/components/ui/icons";
import { ProgressRing } from "@/components/ui/progress-ring";
import { requireUser } from "@/lib/auth";
import { getStudentCourse } from "@/lib/data/learn";
import { clock, plural } from "@/lib/format";

type Params = { params: Promise<{ course: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: (await params).course.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) };
}

export default async function CourseHome({ params }: Params) {
  const { course: slug } = await params;
  const user = await requireUser(`/learn/${slug}`);
  const course = await getStudentCourse(slug, user.id);
  if (!course) notFound();
  if (!course.hasAccess && !course.suspended) redirect(`/courses/${course.slug}`);

  const next = course.nextLesson;
  const totalSeconds = course.lessons.reduce((s, l) => s + (l.durationSeconds ?? 0), 0);
  const finished = course.lessons.length > 0 && course.completedCount === course.lessons.length;

  return (
    <div className="mx-auto max-w-7xl px-6 pt-4 pb-16 sm:px-10">
      <nav aria-label="Breadcrumb" className="mb-6 text-[1rem] text-muted">
        <Link href="/library" className="font-bold hover:underline">My Library</Link> <span aria-hidden="true">/</span> {course.title}
      </nav>

      <section className="grid items-center gap-10 lg:grid-cols-[auto_1fr] lg:gap-16">
        <div className="mx-auto w-[15rem] sm:w-[18rem] lg:mx-0">
          <Book book={{ slug: course.slug, title: course.title, theme: course.theme, imageUrl: course.imageUrl, href: next ? `/learn/${course.slug}/${next.id}` : `/learn/${course.slug}`, progress: course.progress }} size="fluid" pose="stand" titleSize="lg" />
        </div>
        <div>
          {course.status === "archived" && <p className="eyebrow mb-3 text-muted">Archived · still yours to study</p>}
          <h1 className="text-[clamp(2.8rem,8vw,6rem)] font-extrabold tracking-[-0.05em]">{course.title}</h1>
          {course.subtitle && <p className="mt-4 max-w-2xl text-[1.3rem] text-ink-soft">{course.subtitle}</p>}
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <div className="rounded-full bg-ink p-1.5"><ProgressRing value={course.progress} size={96} stroke={7} tone="dark" /></div>
            <p className="text-[1.1rem] text-muted">
              <strong className="text-ink">{course.completedCount} of {plural(course.lessons.length, "lesson")}</strong> complete
              {totalSeconds > 0 && <><br />{clock(totalSeconds)} total</>}
            </p>
          </div>
          {course.suspended ? (
            <p role="status" className="mt-8 max-w-xl rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-card)]">
              This course is paused while a payment question is resolved. Your progress is saved. <Link href="/support" className="font-bold underline">Contact support</Link> if you need help.
            </p>
          ) : (
            next && (
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={`/learn/${course.slug}/${next.id}`} className={buttonClass("primary", "lg")}>
                  <PlayIcon />{next.positionSeconds > 30 ? `Resume lesson ${next.number}` : course.completedCount ? `Start lesson ${next.number}` : "Start the course"}
                </Link>
                <Link href={`/listen?course=${course.slug}&lesson=${next.id}`} className={buttonClass("secondary", "lg")}><HeadphonesIcon className="size-5" />Listen</Link>
              </div>
            )
          )}
        </div>
      </section>

      {finished && (
        <section aria-labelledby="cert-h" className="mt-12 overflow-hidden rounded-[var(--radius-panel)] bg-panel p-8 text-on-panel sm:p-10">
          <p className="eyebrow text-gold">Course complete</p>
          <h2 id="cert-h" className="mt-3 text-[clamp(2rem,4vw,3rem)] font-extrabold">Well done. Your certificate is ready.</h2>
          <Link href={course.certificateId ? `/certificates/${course.certificateId}` : `/learn/${course.slug}/certificate`} className={buttonClass("light", "lg", "mt-6")}>
            {course.certificateId ? "View certificate" : "Receive your certificate"}
          </Link>
        </section>
      )}

      <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="lessons-h">
          <h2 id="lessons-h" className="mb-5 text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">Lessons</h2>
          <div className="card overflow-hidden">
            <LessonList courseSlug={course.slug} lessons={course.lessons} hasAccess={course.hasAccess} />
          </div>
        </section>
        {course.description && (
          <aside aria-labelledby="about-h" className="lg:pt-16">
            <h2 id="about-h" className="text-[1.5rem] font-extrabold">About this course</h2>
            <p className="mt-3 whitespace-pre-line text-ink-soft">{course.description}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
