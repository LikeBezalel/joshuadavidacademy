import type { Metadata } from "next";
import Link from "next/link";
import { ShelfRow, SlabStack } from "@/components/course/bookshelf";
import { buttonClass } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getLibrary } from "@/lib/data/student";
import { plural } from "@/lib/format";
import { toBook } from "@/lib/data/to-book";

export const metadata: Metadata = { title: "My Library" };

export default async function LibraryPage() {
  const user = await requireUser("/library");
  const library = await getLibrary(user.id);
  const books = library.map(toBook);
  const inProgress = library.filter((c) => c.progress > 0 && c.progress < 100).length;

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-16 sm:px-10">
      <header className="mb-8">
        <h1 className="text-[clamp(3.2rem,10vw,7.5rem)] font-extrabold tracking-[-0.055em]">My Library</h1>
        <p className="mt-3 text-[1.15rem] text-muted">
          {plural(library.length, "course")}{inProgress ? ` · ${inProgress} in progress` : ""}
        </p>
      </header>

      {books.length === 0 ? (
        <div className="card p-10">
          <p className="text-[1.2rem]">No courses yet.</p>
          <Link href="/courses" className={buttonClass("primary", "lg", "mt-6")}>Browse courses</Link>
        </div>
      ) : (
        <>
          {/* Phones: stacked slabs */}
          <div className="md:hidden">
            <SlabStack books={books} />
          </div>
          {/* Larger screens: shelves of standing books on the dark panel */}
          <div className="hidden space-y-8 md:block">
            {chunk(books, 3).map((row, i) => (
              <section key={i} aria-label={`Shelf ${i + 1}`} className="rounded-[var(--radius-panel)] bg-panel px-10 pt-10">
                <ShelfRow books={row} />
              </section>
            ))}
          </div>
          {library.some((c) => c.suspended) && (
            <p className="mt-10 text-[1rem] text-muted">
              Some courses are paused while a payment question is resolved. <Link href="/support" className="font-bold underline">Contact support</Link> if you need help.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
