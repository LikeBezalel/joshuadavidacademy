import Link from "next/link";
import { CourseArt } from "@/components/course/course-art";
import { CourseCard } from "@/components/course/course-card";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon, HeadphonesIcon, LibraryIcon, CheckIcon } from "@/components/ui/icons";
import { getCatalog } from "@/lib/data/catalog";

export default async function LandingPage() {
  const courses = await getCatalog();
  const featured = courses.find((c) => c.isFeatured) ?? courses[0];
  return (
    <>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pt-6 pb-20 sm:px-10 lg:grid-cols-[1.15fr_1fr] lg:pt-14">
        <div>
          <p className="eyebrow text-gold-deep">Joshua David Academy</p>
          <h1 className="mt-5 text-[clamp(3.4rem,10.5vw,8.2rem)] font-extrabold tracking-[-0.06em]">Modern study.<br />Timeless truth.</h1>
          <p className="mt-7 max-w-xl text-[1.25rem] text-muted">
            Video courses from the preaching ministry of Joshua David — watch, listen on the go, reflect, and grow deeper in your faith at your own pace.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/courses" className={buttonClass("primary", "lg")}>Explore courses <ArrowRightIcon /></Link>
            <Link href="/sign-in" className={buttonClass("secondary", "lg")}>Sign in</Link>
          </div>
        </div>
        {featured ? (
          <Link href={`/courses/${featured.slug}`} className="group relative mx-auto block w-full max-w-md [perspective:1600px]" aria-label={`Featured course: ${featured.title}`}>
            <div className="relative aspect-[4/5] transition-transform duration-700 ease-[var(--ease-out-soft)] [transform:rotateY(-16deg)_rotateX(6deg)_rotateZ(1deg)] [transform-style:preserve-3d] group-hover:[transform:rotateY(-6deg)_rotateX(2deg)]">
              <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-[1.2rem] bg-[repeating-linear-gradient(90deg,#fbfaf6_0px,#fbfaf6_2px,#e8e1d2_3px)]" />
              <div className="absolute inset-0 overflow-hidden rounded-[1.2rem] shadow-[var(--shadow-book)]">
                <CourseArt title={featured.title} slug={featured.slug} theme={featured.theme} imageUrl={featured.imageUrl} titleSize="xl" className="size-full" priority />
              </div>
            </div>
            <div className="absolute -bottom-8 left-[10%] h-10 w-[80%] rounded-[50%] bg-black/30 blur-2xl" aria-hidden="true" />
          </Link>
        ) : (
          <div className="mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-[1.2rem] shadow-[var(--shadow-book)]">
            <CourseArt title="Courses coming soon" slug="coming-soon" theme="gold" titleSize="xl" className="size-full" priority />
          </div>
        )}
      </section>

      <section aria-labelledby="how-h" className="mx-auto max-w-7xl px-6 sm:px-10">
        <h2 id="how-h" className="sr-only">How it works</h2>
        <ul className="grid gap-6 md:grid-cols-3">
          {[
            { Icon: LibraryIcon, title: "Your own library", body: "Every course you enroll in sits on your shelf, with your place saved in every lesson." },
            { Icon: HeadphonesIcon, title: "Listen anywhere", body: "Switch to audio for the drive or a walk. Your progress follows you." },
            { Icon: CheckIcon, title: "Reflect and complete", body: "Guided reflection questions, downloadable notes, and a certificate when you finish." },
          ].map(({ Icon, title, body }) => (
            <li key={title} className="card p-8">
              <span className="grid size-12 place-items-center rounded-2xl bg-ink text-paper"><Icon className="size-6" /></span>
              <h3 className="mt-6 text-[1.6rem] font-extrabold">{title}</h3>
              <p className="mt-3 text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      {courses.length > 0 && (
        <section aria-labelledby="courses-h" className="mx-auto mt-24 max-w-7xl px-6 sm:px-10">
          <div className="flex items-end justify-between gap-4">
            <h2 id="courses-h" className="text-[clamp(2.4rem,6vw,4.5rem)] font-extrabold">Courses</h2>
            <Link href="/courses" className="inline-flex min-h-12 items-center gap-2 font-bold hover:underline">All courses <ArrowRightIcon /></Link>
          </div>
          <ul className="mt-10 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {courses.slice(0, 3).map((c) => <li key={c.id}><CourseCard course={c} /></li>)}
          </ul>
        </section>
      )}
    </>
  );
}
