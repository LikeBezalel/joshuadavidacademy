import Image from "next/image";
import { useId } from "react";
import { landscape } from "./landscape";

export type CoverTheme = "gold" | "rose" | "sage" | "olive" | "dusk";

export type CourseArtProps = {
  title: string;
  slug: string;
  theme: CoverTheme;
  imageUrl?: string | null;
  /** Show the typeset title on the art (books, cards). */
  showTitle?: boolean;
  /** "fit" scales the title with the cover's own width (a container query), so a cover keeps its look at any size. */
  titleSize?: "sm" | "md" | "lg" | "xl" | "fit";
  className?: string;
  priority?: boolean;
  /** Responsive image hint for uploaded covers. */
  sizes?: string;
};

const titleSizes = {
  sm: "text-[1.05rem] leading-[1.02]",
  md: "text-[clamp(1.4rem,3.2vw,2rem)] leading-[0.98]",
  lg: "text-[clamp(2rem,5vw,3.25rem)] leading-[0.95]",
  xl: "text-[clamp(2.6rem,7vw,4.75rem)] leading-[0.92]",
  fit: "text-[13cqw] leading-[0.95]",
};

/**
 * Course artwork. Generated art (gradient sky + layered hills + typeset title)
 * unless an uploaded cover exists. Decorative: the title is also in the page.
 */
export function CourseArt({ title, slug, theme, imageUrl, showTitle = true, titleSize = "md", className = "", priority, sizes = "(max-width: 768px) 80vw, 480px" }: CourseArtProps) {
  const { sunX, sunY, ridges } = landscape(slug || title);
  // Unique per instance: the same course can appear twice on a page (e.g. phone
  // and desktop layouts), and gradient ids resolve to the first match, which
  // may be inside a hidden layout and then not paint.
  const id = `art-${useId().replace(/[^a-z0-9-]/gi, "")}`;
  return (
    // Positioned "relative" unless the caller places it (absolute/fixed) as a backdrop.
    <div className={`cover-${theme} ${/\b(absolute|fixed)\b/.test(className) ? "" : "relative"} isolate overflow-hidden ${titleSize === "fit" ? "[container-type:inline-size]" : ""} ${className}`} aria-hidden="true">
      {imageUrl ? (
        <Image src={imageUrl} alt="" fill sizes={sizes} className="object-cover" priority={priority} />
      ) : (
        <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="var(--sky-a)" />
              <stop offset="0.55" stopColor="var(--sky-b)" />
              <stop offset="1" stopColor="var(--sky-c)" />
            </linearGradient>
            <radialGradient id={`${id}-sun`} cx={sunX / 400} cy={sunY / 500} r="0.55">
              <stop offset="0" stopColor="#fffaf0" stopOpacity="0.95" />
              <stop offset="0.35" stopColor="#fff4dc" stopOpacity="0.45" />
              <stop offset="1" stopColor="#fff4dc" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-h1`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--hill-a)" stopOpacity="0.85" /><stop offset="1" stopColor="var(--hill-b)" /></linearGradient>
            <linearGradient id={`${id}-h2`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--hill-b)" stopOpacity="0.9" /><stop offset="1" stopColor="var(--hill-c)" /></linearGradient>
            <linearGradient id={`${id}-h3`} x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--hill-c)" stopOpacity="0.92" /><stop offset="1" stopColor="var(--hill-c)" /></linearGradient>
            <filter id={`${id}-soft`}><feGaussianBlur stdDeviation="6" /></filter>
          </defs>
          <rect width="400" height="500" fill={`url(#${id}-sky)`} />
          <rect width="400" height="500" fill={`url(#${id}-sun)`} />
          <path d={ridges[0]} fill={`url(#${id}-h1)`} filter={`url(#${id}-soft)`} opacity="0.9" />
          <path d={ridges[1]} fill={`url(#${id}-h2)`} opacity="0.92" />
          <path d={ridges[2]} fill={`url(#${id}-h3)`} />
        </svg>
      )}
      {/* Sheen, like light across a printed cover. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.28)_0%,rgb(255_255_255/0)_38%,rgb(0_0_0/0)_70%,rgb(0_0_0/0.12)_100%)]" />
      {showTitle && (
        <p className={`font-display absolute inset-x-[9%] top-[9%] font-bold tracking-[-0.035em] text-[var(--ink-on)] ${imageUrl ? "text-paper drop-shadow-[0_2px_12px_rgb(0_0_0/0.45)]" : ""} ${titleSizes[titleSize]}`}>
          {title}
        </p>
      )}
    </div>
  );
}
