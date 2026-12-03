import type { Metadata } from "next";
import Link from "next/link";
import { CourseCard } from "@/components/course/course-card";
import { PromoCode } from "@/components/public/promo-code";
import { InstallApp } from "@/components/pwa/install-app";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getSessionUser } from "@/lib/auth";
import { getCatalog } from "@/lib/data/catalog";
import { getFreeLesson, getPublicSettings } from "@/lib/data/settings";

export const metadata: Metadata = {
  title: "Conference",
  description: "Welcome, conference guests. Watch a lesson free tonight and keep studying at your own pace.",
};

/** Where the conference QR code points (PLAN §4.9). Built for a phone, in a hurry, on conference Wi-Fi. */
export default async function ConferencePage() {
  const [courses, { conferencePromoCode }, user] = await Promise.all([getCatalog(), getPublicSettings(), getSessionUser()]);
  const featured = courses.find((c) => c.isFeatured) ?? courses[0];
  const free = featured ? await getFreeLesson(featured.id) : null;
  const freePath = featured && free ? `/learn/${featured.slug}/${free.id}` : null;
  const watchHref = freePath ? (user ? freePath : `/sign-in?source=conference&next=${encodeURIComponent(freePath)}`) : "/courses";

  return (
    <>
      <section className="mx-auto max-w-5xl px-6 pt-8 pb-14 text-center sm:px-10">
        <p className="eyebrow text-gold-deep">Welcome, conference guests</p>
        <h1 className="mt-4 text-[clamp(3rem,11vw,7rem)] font-extrabold tracking-[-0.06em]">Keep the fire burning.</h1>
        <p className="mx-auto mt-6 max-w-2xl text-[1.25rem] text-muted">
          Take tonight&rsquo;s teaching home. Watch or listen to the courses of Joshua David at your own pace, with your place saved on every device.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href={watchHref} className={buttonClass("primary", "lg")}>
            {freePath ? "Watch a free lesson" : "See the courses"} <ArrowRightIcon />
          </Link>
          {freePath && <Link href="/courses" className={buttonClass("secondary", "lg")}>All courses</Link>}
        </div>
        {freePath && !user && <p className="mt-4 text-muted">Free with your email. No password needed.</p>}
        <div className="mx-auto mt-8 max-w-xl"><InstallApp variant="notice" /></div>
      </section>

      {conferencePromoCode && (
        <section aria-labelledby="offer-h" className="mx-auto max-w-5xl px-6 sm:px-10">
          <div className="rounded-[var(--radius-panel)] bg-panel px-7 py-10 text-on-panel sm:px-12">
            <h2 id="offer-h" className="text-[clamp(1.8rem,4vw,2.8rem)] font-extrabold">Conference offer</h2>
            <p className="mt-3 max-w-xl text-on-panel-muted">Enter this code at checkout for your conference discount.</p>
            <div className="mt-6 text-ink"><PromoCode code={conferencePromoCode} /></div>
          </div>
        </section>
      )}

      {courses.length > 0 && (
        <section aria-labelledby="c-courses-h" className="mx-auto mt-20 max-w-7xl px-6 sm:px-10">
          <h2 id="c-courses-h" className="text-[clamp(2.2rem,5vw,3.8rem)] font-extrabold">Courses</h2>
          <ul className="mt-10 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c, i) => <li key={c.id}><CourseCard course={c} priority={i < 2} /></li>)}
          </ul>
        </section>
      )}
    </>
  );
}
