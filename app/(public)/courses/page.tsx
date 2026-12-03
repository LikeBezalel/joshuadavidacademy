import type { Metadata } from "next";
import { CourseCard } from "@/components/course/course-card";
import { getCatalog } from "@/lib/data/catalog";

export const metadata: Metadata = { title: "Courses", description: "Video courses from the preaching ministry of Joshua David." };

export default async function CoursesPage() {
  const courses = await getCatalog();
  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 sm:px-10">
      <h1 className="text-[clamp(3.2rem,10vw,7.5rem)] font-extrabold tracking-[-0.055em]">Courses</h1>
      <p className="mt-4 max-w-2xl text-[1.2rem] text-muted">Study at your own pace. Watch or listen, reflect with guided questions, and keep lifetime access to every course you enroll in.</p>
      {courses.length === 0 ? (
        <p className="card mt-12 p-10 text-[1.2rem]">New courses are on the way. Check back soon.</p>
      ) : (
        <ul className="mt-14 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c, i) => <li key={c.id}><CourseCard course={c} priority={i < 3} /></li>)}
        </ul>
      )}
    </div>
  );
}
