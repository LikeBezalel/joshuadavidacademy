"use client";

import { useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { useState, type CSSProperties } from "react";
import { CourseArt, type CoverTheme } from "./course-art";

export type BookData = {
  slug: string;
  title: string;
  theme: CoverTheme;
  imageUrl?: string | null;
  href: string;
  progress?: number; // 0-100
  subtitle?: string;
};

/**
 * A physical-feeling course book: cover art front, a page block and a spine
 * edge for thickness, and a soft contact shadow. Clicking it swings the cover
 * open before navigating (book-opening transition). Reduced motion: a quick
 * fade, then navigation. Keyboard: it's a real link (Enter opens).
 */
export function Book({
  book,
  pose = "stand",
  size = "md",
  className = "",
  style,
  titleSize,
}: {
  book: BookData;
  pose?: "stand" | "tilt-left" | "tilt-right" | "slab";
  size?: "sm" | "md" | "lg" | "fluid";
  className?: string;
  style?: CSSProperties;
  titleSize?: "sm" | "md" | "lg" | "xl";
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [opening, setOpening] = useState(false);

  const widths = { sm: "w-[9.5rem]", md: "w-[13rem] sm:w-[14.5rem]", lg: "w-[16rem] sm:w-[19rem]", fluid: "w-full" };
  const poses: Record<string, string> = {
    stand: "[transform:rotateY(-14deg)_rotateX(4deg)]",
    "tilt-left": "[transform:rotateY(18deg)_rotateX(4deg)_rotateZ(-2deg)]",
    "tilt-right": "[transform:rotateY(-22deg)_rotateX(4deg)_rotateZ(2deg)]",
    slab: "[transform:rotateX(52deg)_rotateZ(-8deg)]",
  };
  const depth = pose === "slab" ? 22 : 18;

  function open(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (opening) return;
    setOpening(true);
    window.setTimeout(() => router.push(book.href), reduce ? 120 : 620);
  }

  return (
    <a
      href={book.href}
      onClick={open}
      className={`group relative block shrink-0 [perspective:1400px] focus-visible:outline-offset-8 ${widths[size]} ${className}`}
      style={style}
      aria-label={`${book.title}${typeof book.progress === "number" ? `, ${Math.round(book.progress)}% complete` : ""}`}
    >
      <div
        className={`relative aspect-[4/5] transition-transform duration-500 ease-[var(--ease-out-soft)] [transform-style:preserve-3d] ${poses[pose]} ${
          opening && !reduce ? "[transform:rotateY(0deg)_rotateX(0deg)_translateZ(60px)_scale(1.04)]" : "group-hover:[transform:rotateY(-6deg)_rotateX(2deg)_translateY(-6px)]"
        } ${opening && reduce ? "opacity-60" : ""}`}
      >
        {/* Page block (visible when the cover swings open) */}
        <div className="absolute inset-0 rounded-[0.9rem] bg-[repeating-linear-gradient(90deg,#fbfaf6_0px,#fbfaf6_2px,#ece6d8_3px)] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]"
          style={{ transform: `translateZ(-${depth}px)` }} />
        <div className="absolute inset-0 grid place-items-center rounded-[0.9rem] bg-paper" style={{ transform: `translateZ(-${depth - 2}px)` }}>
          <span className="eyebrow text-gold-deep">Open</span>
        </div>
        {/* Spine edge (right) */}
        <div className="absolute top-0 right-0 h-full origin-right rounded-r-[0.5rem] bg-[linear-gradient(90deg,rgb(0_0_0/0.25),rgb(0_0_0/0.05))]"
          style={{ width: depth, transform: "rotateY(90deg)" }} />
        {/* Bottom edge (pages) */}
        <div className="absolute bottom-0 left-0 w-full origin-bottom bg-[repeating-linear-gradient(0deg,#f6f1e6_0px,#f6f1e6_2px,#e2dacb_3px)]"
          style={{ height: depth, transform: "rotateX(-90deg)" }} />
        {/* Front cover: swings open from the left edge */}
        <div
          className={`absolute inset-0 origin-left overflow-hidden rounded-[0.9rem] shadow-[var(--shadow-book)] transition-transform duration-[600ms] ease-[cubic-bezier(0.65,0,0.35,1)] [backface-visibility:hidden] ${
            opening && !reduce ? "[transform:rotateY(-150deg)]" : ""
          }`}
        >
          <CourseArt title={book.title} slug={book.slug} theme={book.theme} imageUrl={book.imageUrl} showTitle={!book.imageUrl} titleSize={titleSize ?? (size === "lg" ? "lg" : size === "sm" ? "sm" : "md")} className="size-full" />
          {typeof book.progress === "number" && book.progress > 0 && (
            <div className="absolute inset-x-[9%] bottom-[7%] h-1.5 overflow-hidden rounded-full bg-black/20">
              <div className="h-full rounded-full bg-paper" style={{ width: `${Math.min(100, book.progress)}%` }} />
            </div>
          )}
        </div>
      </div>
      {/* Contact shadow */}
      <div className="pointer-events-none absolute -bottom-6 left-[8%] h-8 w-[84%] rounded-[50%] bg-black/30 blur-xl transition-opacity group-hover:opacity-70" aria-hidden="true" />
    </a>
  );
}
