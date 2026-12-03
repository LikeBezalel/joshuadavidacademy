import type { Metadata } from "next";
import Link from "next/link";
import { ShelfRow } from "@/components/course/bookshelf";
import { ContinueCard } from "@/components/home/continue-card";
import { StatCard } from "@/components/home/stat-card";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { getContinue, getLibrary, getStudyStats } from "@/lib/data/student";
import { toBook } from "@/lib/data/to-book";
import { createClient } from "@/lib/supabase/server";
import { firstName, greeting, twoDigit } from "@/lib/format";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await requireUser("/home");
  const supabase = await createClient();
  const [{ notice }, library, stats, cont, { data: profile }] = await Promise.all([
    searchParams,
    getLibrary(user.id),
    getStudyStats(user.id),
    getContinue(user.id),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const name = firstName(profile?.full_name);

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-16 sm:px-10">
      {notice === "admin_only" && (
        <p role="status" className="mb-6 rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-card)]">That page is for academy staff only.</p>
      )}
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-muted">{greeting()}{name ? `, ${name}` : ""}</p>
          <h1 className="mt-3 text-[clamp(3.2rem,10vw,7.5rem)] font-extrabold tracking-[-0.055em]">Your study</h1>
        </div>
      </header>

      {library.length === 0 ? (
        <section className="card grid gap-6 p-8 sm:p-12 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h2 className="text-[clamp(2rem,4vw,3rem)] font-extrabold">Your shelf is empty — for now.</h2>
            <p className="mt-4 max-w-xl text-[1.15rem] text-muted">
              When you enroll in a course it appears here, ready to pick up exactly where you left off.
            </p>
            <Link href="/courses" className={buttonClass("primary", "lg", "mt-8")}>Browse courses <ArrowRightIcon /></Link>
          </div>
        </section>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            {cont ? <ContinueCard item={cont} /> : <div className="card p-8"><p className="text-[1.15rem]">Your courses don&apos;t have lessons yet. Check back soon.</p></div>}
            <div className="grid grid-cols-2 gap-6">
              <StatCard label="Lessons completed" value={twoDigit(stats.lessonsCompleted)} />
              <StatCard label="Hours studied" value={stats.hoursStudied.toFixed(1)} />
            </div>
          </div>

          <section aria-labelledby="lib-h" className="mt-8 overflow-hidden rounded-[var(--radius-panel)] bg-panel px-6 pt-8 text-on-panel sm:px-10 sm:pt-10">
            <div className="flex items-end justify-between gap-4">
              <h2 id="lib-h" className="text-[clamp(2rem,4.5vw,3.4rem)] font-extrabold">Your library</h2>
              <Link href="/library" className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full px-4 font-bold whitespace-nowrap text-on-panel hover:bg-white/10">
                View all <ArrowRightIcon />
              </Link>
            </div>
            <ShelfRow books={library.slice(0, 6).map(toBook)} />
          </section>
        </>
      )}
    </div>
  );
}
