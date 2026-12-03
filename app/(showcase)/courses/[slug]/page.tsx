import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StageNotice } from "@/components/showcase/notice";
import { CheckIcon, LockIcon } from "@/components/ui/icons";
import { getSessionUser } from "@/lib/auth";
import { formatPrice } from "@/lib/data/catalog";
import { getSalesCourse } from "@/lib/data/course-page";
import { clock } from "@/lib/format";
import { stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ checkout?: string; buy?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getSalesCourse((await params).slug);
  if (!c) return { title: "Course not found" };
  return { title: c.title, description: c.subtitle ?? undefined, openGraph: { title: c.title, description: c.subtitle ?? undefined } };
}

const NOTICES: Record<string, { tone: "info" | "warn"; text: string }> = {
  cancelled: { tone: "info", text: "Checkout was cancelled. You haven't been charged." },
  owned: { tone: "info", text: "You already have this course." },
  paused: { tone: "warn", text: "Your access to this course is paused while a payment issue is reviewed. Please contact support." },
  unavailable: { tone: "warn", text: "This course isn't available for purchase right now. Please try again soon." },
  error: { tone: "warn", text: "We couldn't start checkout. Please try again in a moment." },
};

/**
 * Below the book (which lives in the shared stage): what the course covers and
 * its lessons, on the course's own colour.
 */
export default async function CoursePage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const course = await getSalesCourse(slug);
  if (!course) notFound();
  const user = await getSessionUser();
  let owned = false;
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("has_course_access", { p_course: course.id });
    owned = data === true;
  }
  const notice = sp.checkout ? NOTICES[sp.checkout] : sp.buy && user && !owned ? { tone: "info" as const, text: "You're signed in. Choose Enroll to continue to secure checkout." } : undefined;
  const canBuy = stripeConfigured() && !owned;

  return (
    <div className="mx-auto max-w-7xl px-6 pt-12 pb-24 sm:px-10">
      {notice && <StageNotice key={sp.checkout ?? "buy"} tone={notice.tone} text={notice.text} />}
      <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {course.description && (
          <section aria-labelledby="about-h">
            <h2 id="about-h" className="text-[2rem] font-extrabold tracking-[-0.03em]">About this course</h2>
            <div className="mt-4 text-[1.15rem] leading-relaxed whitespace-pre-line">{course.description}</div>
            <ul className="mt-8 grid gap-3">
              {["Video lessons you can also listen to with the screen off", "Guided reflection questions, private to you", "Notes and study guides to download", "Ask questions and hear back from the ministry team", "A certificate when you finish"].map((f) => (
                <li key={f} className="flex gap-3"><CheckIcon className="mt-1 size-5 shrink-0 opacity-80" />{f}</li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="lessons-h" id="lessons" className="scroll-mt-24">
          <h2 id="lessons-h" className="text-[2rem] font-extrabold tracking-[-0.03em]">Lessons</h2>
          <ol className="st-line st-chip mt-4 divide-y divide-[var(--st-line)] overflow-hidden rounded-[1.5rem] border">
            {course.lessons.map((l, i) => (
              <li key={l.id} className="flex items-start gap-4 px-5 py-4">
                <span className="font-display tabular st-muted w-7 shrink-0 pt-0.5 text-center font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{l.title}</span>
                  {l.description && <span className="st-muted mt-1 block text-[0.95rem]">{l.description}</span>}
                </span>
                <span className="st-muted flex shrink-0 items-center gap-2 text-[0.9rem]">
                  {l.isFreePreview && !owned ? <span className="st-solid rounded-full px-2.5 py-0.5 font-bold">Free</span> : !owned && <span><LockIcon className="size-4" /><span className="sr-only">Included with enrollment</span></span>}
                  {l.durationSeconds ? <span className="tabular">{clock(l.durationSeconds)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {canBuy && (
            <form action="/api/checkout" method="post" className="mt-6">
              <input type="hidden" name="courseId" value={course.id} />
              <button className="st-solid font-display inline-flex min-h-12 items-center rounded-full px-6 text-[1.05rem] font-bold">Enroll · {formatPrice(course.priceCents, course.currency)}</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
