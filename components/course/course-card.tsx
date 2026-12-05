import Link from "next/link";
import { formatPrice, formatRuntime, type CatalogCourse } from "@/lib/data/catalog";
import { plural } from "@/lib/format";
import { CourseArt } from "./course-art";

/** Catalog card: a cover that lifts like a book being picked up. */
export function CourseCard({ course, priority }: { course: CatalogCourse; priority?: boolean }) {
  const runtime = formatRuntime(course.totalSeconds);
  return (
    <Link href={`/courses/${course.slug}`} className="group block [perspective:1200px]">
      <div className="aspect-[4/5] overflow-hidden rounded-[1.1rem] shadow-[var(--shadow-book)] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:[transform:rotateX(4deg)_rotateY(-8deg)_translateY(-8px)]">
        <CourseArt title={course.title} slug={course.slug} theme={course.theme} imageUrl={course.imageUrl} showTitle={!course.imageUrl} titleSize="lg" className="size-full" priority={priority} />
      </div>
      <h3 className="mt-6 text-[1.6rem] font-extrabold">{course.title}</h3>
      {course.subtitle && <p className="mt-1 text-[1.05rem] text-muted">{course.subtitle}</p>}
      <p className="mt-3 text-[1rem] font-bold text-ink-soft">
        {[course.priceCents ? formatPrice(course.priceCents, course.currency) : "Free", plural(course.lessonCount, "lesson"), runtime].filter(Boolean).join(" · ")}
      </p>
    </Link>
  );
}
