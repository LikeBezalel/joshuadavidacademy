import Image from "next/image";

export type CoverTheme = "gold" | "rose" | "sage" | "olive" | "dusk";

export type CourseArtProps = {
  title: string;
  slug: string;
  theme: CoverTheme;
  imageUrl?: string | null;
  /** Show the typeset title on the art (books, cards). */
  showTitle?: boolean;
  titleSize?: "sm" | "md" | "lg" | "xl";
  className?: string;
  priority?: boolean;
};

/** Small deterministic PRNG so each course gets its own, stable landscape. */
function seeded(slug: string) {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i += 1) h = Math.imul(h ^ slug.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hill(rand: () => number, baseY: number, amp: number) {
  // A soft rolling ridge across a 400x500 canvas.
  const a = baseY - amp * (0.4 + rand() * 0.6);
  const b = baseY - amp * (0.2 + rand() * 0.8);
  const c = baseY - amp * (0.3 + rand() * 0.7);
  const x1 = 90 + rand() * 60;
  const x2 = 250 + rand() * 60;
  return `M0 ${a} C ${x1 * 0.6} ${a - amp * 0.4}, ${x1} ${b + amp * 0.3}, ${x1 + 40} ${b} S ${x2 - 30} ${c - amp * 0.5}, ${x2 + 20} ${c} S 380 ${a + amp * 0.2}, 400 ${b - amp * 0.2} L400 500 L0 500 Z`;
}

const titleSizes = {
  sm: "text-[1.05rem] leading-[1.02]",
  md: "text-[clamp(1.4rem,3.2vw,2rem)] leading-[0.98]",
  lg: "text-[clamp(2rem,5vw,3.25rem)] leading-[0.95]",
  xl: "text-[clamp(2.6rem,7vw,4.75rem)] leading-[0.92]",
};

/**
 * Course artwork. Generated art (gradient sky + layered hills + typeset title)
 * unless an uploaded cover exists. Decorative: the title is also in the page.
 */
export function CourseArt({ title, slug, theme, imageUrl, showTitle = true, titleSize = "md", className = "", priority }: CourseArtProps) {
  const rand = seeded(slug || title);
  const id = `art-${(slug || "x").replace(/[^a-z0-9-]/gi, "")}`;
  const sunX = 120 + rand() * 180;
  const sunY = 150 + rand() * 80;
  return (
    // Positioned "relative" unless the caller places it (absolute/fixed) as a backdrop.
    <div className={`cover-${theme} ${/\b(absolute|fixed)\b/.test(className) ? "" : "relative"} isolate overflow-hidden ${className}`} aria-hidden="true">
      {imageUrl ? (
        <Image src={imageUrl} alt="" fill sizes="(max-width: 768px) 80vw, 480px" className="object-cover" priority={priority} />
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
          <path d={hill(rand, 330, 90)} fill={`url(#${id}-h1)`} filter={`url(#${id}-soft)`} opacity="0.9" />
          <path d={hill(rand, 395, 80)} fill={`url(#${id}-h2)`} opacity="0.92" />
          <path d={hill(rand, 455, 60)} fill={`url(#${id}-h3)`} />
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
