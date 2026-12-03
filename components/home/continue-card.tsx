import Link from "next/link";
import { CourseArt } from "@/components/course/course-art";
import { buttonClass, PlayIcon } from "@/components/ui/button";
import { ProgressRing } from "@/components/ui/progress-ring";
import type { ContinueItem } from "@/lib/data/student";
import { clock } from "@/lib/format";

/** The gradient "Continue" card from the mockup: course art bleeds behind, ring on the right. */
export function ContinueCard({ item }: { item: ContinueItem }) {
  const href = `/learn/${item.course.slug}/${item.lessonId}`;
  return (
    <section aria-labelledby="continue-h" className="relative isolate overflow-hidden rounded-[var(--radius-panel)] shadow-[var(--shadow-book)]">
      <CourseArt title="" slug={item.course.slug} theme={item.course.theme} imageUrl={item.course.imageUrl} showTitle={false} className="absolute inset-0 -z-10 size-full" priority />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(251_250_246/0.92)_0%,rgb(251_250_246/0.7)_45%,rgb(251_250_246/0)_80%)]" />
      <div className="grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="eyebrow text-ink/70">Continue</p>
              <h2 id="continue-h" className="mt-3 text-[clamp(2rem,4.6vw,3.4rem)] font-extrabold">{item.course.title}</h2>
            </div>
            <div className="shrink-0 md:hidden">
              <ProgressRing value={item.course.progress} size={88} stroke={7} label={`${item.course.title}: ${item.course.progress}% complete`} />
            </div>
          </div>
          <p className="mt-3 text-[1.15rem] text-ink-soft">
            Lesson {item.lessonNumber} · <span className="font-bold">{item.lessonTitle}</span>
            {item.positionSeconds > 30 && <span className="text-muted"> · resume at {clock(item.positionSeconds)}</span>}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={href} className={buttonClass("primary", "lg", "px-6 sm:px-8")}><PlayIcon />{item.positionSeconds > 30 ? "Resume" : "Start lesson"}</Link>
            <Link href={`/listen?course=${item.course.slug}&lesson=${item.lessonId}`} className={buttonClass("light", "lg", "px-6 ring-1 ring-black/5 sm:px-8")}>Listen</Link>
          </div>
        </div>
        <div className="hidden md:block">
          <ProgressRing value={item.course.progress} size={168} label={`${item.course.title}: ${item.course.progress}% complete`} />
        </div>
      </div>
    </section>
  );
}
