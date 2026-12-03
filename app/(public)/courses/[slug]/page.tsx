import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Book } from "@/components/course/book";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { CheckIcon, LockIcon, PlaySmallIcon } from "@/components/ui/icons";
import { getSessionUser } from "@/lib/auth";
import { formatPrice, formatRuntime } from "@/lib/data/catalog";
import { getSalesCourse } from "@/lib/data/course-page";
import { clock, plural } from "@/lib/format";
import { stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ checkout?: string; buy?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getSalesCourse((await params).slug);
  if (!c) return { title: "Course not found" };
  return { title: c.title, description: c.subtitle ?? undefined, openGraph: { title: c.title, description: c.subtitle ?? undefined, images: c.imageUrl ? [c.imageUrl] : undefined } };
}

const NOTICES: Record<string, { tone: "info" | "warn"; text: string }> = {
  cancelled: { tone: "info", text: "Checkout was cancelled. You haven't been charged." },
  owned: { tone: "info", text: "You already have this course." },
  paused: { tone: "warn", text: "Your access to this course is paused while a payment issue is reviewed. Please contact support." },
  unavailable: { tone: "warn", text: "This course isn't available for purchase right now. Please try again soon." },
  error: { tone: "warn", text: "We couldn't start checkout. Please try again in a moment." },
};

export default async function CoursePage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const course = await getSalesCourse(slug);
  if (!course) notFound();
  const user = await getSessionUser();
  let access: "none" | "active" | "paused" = "none";
  if (user) {
    const supabase = await createClient();
    const [{ data: has }, { data: enr }] = await Promise.all([
      supabase.rpc("has_course_access", { p_course: course.id }),
      supabase.from("enrollments").select("suspended_at").eq("user_id", user.id).eq("course_id", course.id).is("revoked_at", null).maybeSingle(),
    ]);
    access = has === true ? "active" : enr?.suspended_at ? "paused" : "none";
  }
  const runtime = formatRuntime(course.lessons.reduce((s, l) => s + (l.durationSeconds ?? 0), 0));
  const notice = sp.checkout ? NOTICES[sp.checkout] : undefined;
  const previews = course.lessons.filter((l) => l.isFreePreview);
  const canBuy = stripeConfigured();

  const cta =
    access === "active" ? (
      <ButtonLink href={`/learn/${course.slug}`} size="lg">Go to course</ButtonLink>
    ) : access === "paused" ? (
      <p className="font-bold">Access paused — please contact support.</p>
    ) : !canBuy ? (
      <p className="font-bold text-muted">Enrollment opens soon.</p>
    ) : (
      <form action="/api/checkout" method="post">
        <input type="hidden" name="courseId" value={course.id} />
        <button className={buttonClass("primary", "lg", `${sp.buy ? "ring-4 ring-gold/60" : ""}`)}>
          {user ? `Enroll for ${formatPrice(course.priceCents, course.currency)}` : `Sign in to enroll · ${formatPrice(course.priceCents, course.currency)}`}
        </button>
      </form>
    );

  return (
    <div className="mx-auto max-w-7xl px-6 pt-4 sm:px-10">
      {notice && (
        <p role={notice.tone === "warn" ? "alert" : "status"} className={`mb-8 rounded-2xl p-4 font-bold ${notice.tone === "warn" ? "bg-amber/20" : "bg-cream"}`}>{notice.text}</p>
      )}
      <section className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <div>
          <p className="eyebrow text-gold-deep">Course</p>
          <h1 className="mt-3 text-[clamp(2.8rem,8vw,6rem)] leading-[0.95] font-extrabold tracking-[-0.05em]">{course.title}</h1>
          {course.subtitle && <p className="mt-5 max-w-xl text-[1.3rem] text-muted">{course.subtitle}</p>}
          <p className="mt-6 font-bold text-ink-soft">{[plural(course.lessons.length, "lesson"), runtime, "Lifetime access", "Watch or listen"].filter(Boolean).join(" · ")}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            {cta}
            {access === "none" && previews[0] && (
              <Link href={user ? `/learn/${course.slug}/${previews[0].id}` : `/sign-in?next=${encodeURIComponent(`/learn/${course.slug}/${previews[0].id}`)}`} className="inline-flex min-h-12 items-center gap-2 px-2 font-bold underline-offset-4 hover:underline">
                <PlaySmallIcon className="size-4" /> Watch a free lesson
              </Link>
            )}
          </div>
          {access === "none" && canBuy && <p className="mt-4 text-[0.95rem] text-muted">One-time payment. Secure checkout by Stripe. Promo codes accepted.</p>}
        </div>
        <div className="mx-auto w-[min(15rem,60%)] sm:w-[min(22rem,80%)]">
          <Book book={{ slug: course.slug, title: course.title, theme: course.theme, imageUrl: course.imageUrl, href: access === "active" ? `/learn/${course.slug}` : "#lessons" }} size="fluid" />
        </div>
      </section>

      <div className="mt-20 grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {course.description && (
          <section aria-labelledby="about-h">
            <h2 id="about-h" className="text-[2rem] font-extrabold">About this course</h2>
            <div className="mt-4 text-[1.15rem] leading-relaxed whitespace-pre-line">{course.description}</div>
            <ul className="mt-8 grid gap-3">
              {["Video lessons you can also listen to with the screen off", "Guided reflection questions, private to you", "Notes and study guides to download", "Ask questions and hear back from the ministry team", "A certificate when you finish"].map((f) => (
                <li key={f} className="flex gap-3"><CheckIcon className="mt-1 size-5 shrink-0 text-gold-deep" />{f}</li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="lessons-h" id="lessons" className="scroll-mt-24">
          <h2 id="lessons-h" className="text-[2rem] font-extrabold">Lessons</h2>
          <ol className="mt-4 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card">
            {course.lessons.map((l, i) => (
              <li key={l.id} className="flex items-start gap-4 px-5 py-4">
                <span className="font-display tabular w-7 shrink-0 pt-0.5 text-center font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{l.title}</span>
                  {l.description && <span className="mt-1 block text-[0.95rem] text-muted">{l.description}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[0.9rem] text-muted">
                  {l.isFreePreview && access !== "active" ? <span className="rounded-full bg-gold/20 px-2.5 py-0.5 font-bold text-gold-deep">Free</span> : access !== "active" && <span><LockIcon className="size-4" /><span className="sr-only">Included with enrollment</span></span>}
                  {l.durationSeconds ? <span className="tabular">{clock(l.durationSeconds)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {access === "none" && canBuy && <div className="mt-6">{cta}</div>}
        </section>
      </div>
    </div>
  );
}
