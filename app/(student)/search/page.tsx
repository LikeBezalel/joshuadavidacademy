import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { SearchIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { plural } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

type Hit = { result_type: string; course_id: string; course_slug: string; course_title: string; lesson_id: string | null; lesson_title: string | null; snippet: string | null; locked: boolean };

/**
 * ts_headline marks matches with <b>…</b>. The snippet is rendered as TEXT, and
 * only those markers become <mark>, so lesson content can never inject markup.
 */
function Snippet({ text }: { text: string }) {
  const parts = text.split(/<\/?b>/);
  return (
    <p className="mt-2 text-ink-soft">
      {parts.map((p, i) => (i % 2 ? <mark key={i} className="rounded bg-gold/25 px-0.5 text-ink">{p}</mark> : <Fragment key={i}>{p}</Fragment>))}
    </p>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireUser("/search");
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 200) ?? "";
  let hits: Hit[] = [];
  let failed = false;
  if (q) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_catalog", { p_query: q, p_limit: 30 });
    if (error) failed = true;
    hits = (data ?? []) as Hit[];
  }
  const courses = hits.filter((h) => h.result_type === "course");
  const lessons = hits.filter((h) => h.result_type === "lesson");

  return (
    <div className="mx-auto max-w-4xl px-6 pt-6 pb-16 sm:px-10">
      <h1 className="text-[clamp(2.8rem,8vw,5rem)] font-extrabold tracking-[-0.05em]">Search</h1>
      <form role="search" action="/search" className="mt-6">
        <label htmlFor="q" className="sr-only">Search courses, lessons and teachings</label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-5 size-6 -translate-y-1/2 text-muted" />
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={200}
            autoFocus={!q}
            placeholder="Faith, the Psalms, a phrase from a teaching…"
            className="min-h-16 w-full rounded-full border border-line bg-paper pr-32 pl-14 text-[1.15rem] shadow-[var(--shadow-card)] focus:border-ink focus:outline-none"
          />
          <button className="absolute top-1/2 right-2 min-h-12 -translate-y-1/2 rounded-full bg-ink px-6 font-display font-semibold text-paper">Search</button>
        </div>
        <p className="mt-3 text-muted">Searches course and lesson titles, and the words spoken in every lesson you have access to.</p>
      </form>

      <div className="mt-10" aria-live="polite">
        {failed ? (
          <p role="alert" className="font-bold text-danger">Search isn&rsquo;t working right now. Please try again in a moment.</p>
        ) : !q ? null : hits.length === 0 ? (
          <div className="card p-8">
            <p className="text-[1.15rem] font-bold">Nothing found for &ldquo;{q}&rdquo;.</p>
            <p className="mt-2 text-muted">Try fewer words, or a different word for the same idea.</p>
          </div>
        ) : (
          <>
            <p className="mb-6 text-muted">{plural(hits.length, "result")} for &ldquo;{q}&rdquo;</p>
            {courses.length > 0 && (
              <section aria-labelledby="r-courses" className="mb-10">
                <h2 id="r-courses" className="eyebrow mb-3 text-gold-deep">Courses</h2>
                <ul className="grid gap-3">
                  {courses.map((h) => (
                    <li key={h.course_id}>
                      <Link href={`/courses/${h.course_slug}`} className="card block p-6 transition-shadow hover:ring-1 hover:ring-gold">
                        <p className="font-display text-[1.35rem] font-bold">{h.course_title}</p>
                        {h.snippet?.trim() && <Snippet text={h.snippet} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {lessons.length > 0 && (
              <section aria-labelledby="r-lessons">
                <h2 id="r-lessons" className="eyebrow mb-3 text-gold-deep">Lessons</h2>
                <ul className="grid gap-3">
                  {lessons.map((h) => (
                    <li key={h.lesson_id}>
                      <Link href={h.locked ? `/courses/${h.course_slug}` : `/learn/${h.course_slug}/${h.lesson_id}`} className="card block p-6 transition-shadow hover:ring-1 hover:ring-gold">
                        <p className="text-[0.95rem] text-muted">{h.course_title}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-[1.25rem] font-bold">
                          {h.lesson_title}
                          {h.locked && <span className="rounded-full bg-black/5 px-3 py-0.5 font-sans text-[0.85rem] font-bold text-muted">Not in your library</span>}
                        </p>
                        {h.snippet?.trim() && <Snippet text={h.snippet} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
