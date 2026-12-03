import type { Metadata } from "next";
import Link from "next/link";
import { BookStack, type StackBook } from "@/components/course/book-stack";
import { buttonClass } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getLibrary } from "@/lib/data/student";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "My Library" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tone?: string }> }) {
  // TEMP design preview: ?tone=light (remove once the owner picks one).
  const tone = (await searchParams).tone === "light" ? "light" : "dark";
  const user = await requireUser("/library");
  const library = await getLibrary(user.id);
  const books: StackBook[] = library.map((c) => ({
    slug: c.slug,
    title: c.title,
    theme: c.theme,
    imageUrl: c.imageUrl,
    href: `/learn/${c.slug}`,
    progress: c.progress,
    meta: c.suspended ? "Paused" : c.progress >= 100 ? "Finished" : c.completedLessons > 0 ? `${c.completedLessons} of ${c.totalLessons} lessons done` : "Not started",
  }));
  const inProgress = library.filter((c) => c.progress > 0 && c.progress < 100).length;

  return (
    <div className={`min-h-[calc(100dvh-5.5rem)] max-md:-mb-24 max-md:pb-24 md:mx-4 md:rounded-[var(--radius-panel)] ${tone === "dark" ? "bg-panel text-on-panel" : "bg-cream text-ink"}`}>
      <div className="mx-auto max-w-7xl px-6 pt-8 pb-16 sm:px-10 sm:pt-12">
        <header className="mb-6 md:mb-2">
          <h1 className="text-[clamp(2.8rem,8vw,5.5rem)] leading-[0.95] font-extrabold tracking-[-0.05em]">My Library</h1>
          <p className={`mt-3 text-[1.1rem] ${tone === "dark" ? "text-on-panel-muted" : "text-muted"}`}>
            {plural(library.length, "course")}{inProgress ? ` · ${inProgress} in progress` : ""}
            {books.length > 0 && <span className="hidden md:inline"> · Scroll to browse, pick a book to open it</span>}
          </p>
        </header>

        {books.length === 0 ? (
          <div className={`rounded-3xl p-10 ${tone === "dark" ? "bg-panel-2" : "bg-card"}`}>
            <p className="text-[1.2rem]">No courses yet.</p>
            <Link href="/courses" className={buttonClass("secondary", "lg", "mt-6")}>Browse courses</Link>
          </div>
        ) : (
          <BookStack books={books} tone={tone} />
        )}
        {library.some((c) => c.suspended) && (
          <p className={`mt-10 text-[1rem] ${tone === "dark" ? "text-on-panel-muted" : "text-muted"}`}>
            Some courses are paused while a payment question is resolved. <Link href="/support" className="font-bold underline">Contact support</Link> if you need help.
          </p>
        )}
      </div>
    </div>
  );
}
