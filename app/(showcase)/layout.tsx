import { SiteFooter } from "@/components/public/site-footer";
import { Stage } from "@/components/showcase/stage";
import type { StageCourse } from "@/components/showcase/types";
import { formatPrice, formatRuntime } from "@/lib/data/catalog";
import { getShowcase } from "@/lib/data/showcase";

/**
 * The homepage and the course pages share this layout, so the stage (and its
 * animation state) survives navigation between them: a cover can travel from
 * the homepage carousel into a course page without a reload.
 */
export default async function ShowcaseLayout({ children }: { children: React.ReactNode }) {
  const { courses, access, signedIn, canBuy } = await getShowcase();
  const stage: StageCourse[] = courses.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    description: c.description,
    theme: c.theme,
    imageUrl: c.imageUrl,
    color: c.color,
    spineUrl: c.spineUrl,
    backUrl: c.backUrl,
    lessonCount: c.lessonCount,
    runtime: formatRuntime(c.totalSeconds),
    price: formatPrice(c.priceCents, c.currency),
    previewLessonId: c.previewLessonId,
    access: access[c.id] ?? "none",
    featured: c.isFeatured,
  }));
  return (
    <>
      <Stage courses={stage} signedIn={signedIn} canBuy={canBuy}>
        {children}
      </Stage>
      <SiteFooter flush />
    </>
  );
}
