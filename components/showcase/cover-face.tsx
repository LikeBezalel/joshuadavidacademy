import { CourseArt, type CoverTheme } from "@/components/course/course-art";

export type CoverInfo = { slug: string; title: string; theme: CoverTheme; imageUrl: string | null };

/** One image size for every place a cover appears in the showcase, so the browser reuses it during transitions. */
export const COVER_SIZES = "(min-width: 1024px) 400px, 62vw";

/**
 * The front of a book, flat. Used for carousel cards, the next-course preview
 * and the 3D book's front, so a hand-off between them is pixel-identical.
 * Uploaded covers are shown exactly as designed; generated ones get a title
 * that scales with the cover. Corners are proportional (see .book-corners).
 */
export function CoverFace({ cover, priority, className = "" }: { cover: CoverInfo; priority?: boolean; className?: string }) {
  return (
    <div className={`book-corners absolute inset-0 overflow-hidden ${className}`}>
      <CourseArt title={cover.title} slug={cover.slug} theme={cover.theme} imageUrl={cover.imageUrl} showTitle={!cover.imageUrl} titleSize="fit" sizes={COVER_SIZES} priority={priority} className="size-full" />
      {/* The hinge, where the cover folds round to the spine. */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[5%] bg-[linear-gradient(90deg,rgb(0_0_0/0.22),rgb(255_255_255/0.14)_45%,rgb(0_0_0/0.06)_70%,transparent)]" />
    </div>
  );
}
