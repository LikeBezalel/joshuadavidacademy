"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { CourseArt, type CoverTheme } from "./course-art";

export type StackBook = {
  slug: string;
  title: string;
  theme: CoverTheme;
  imageUrl: string | null;
  href: string;
  progress: number; // 0-100
  meta: string; // e.g. "Lesson 4 of 8" or "Finished"
};

const INTRO_KEY = "jda:library-intro";
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * The library as a stack of books (after the "records" reference): on first
 * visit in a session the books fly in blurred and settle into a tilted stack,
 * then it's an ordinary scrollable list. Phones stack downwards; larger
 * screens run the same stack sideways. Every book is a real link with a full
 * accessible name; reduced motion skips the flight entirely.
 */
export function BookStack({ books, tone = "dark" }: { books: StackBook[]; tone?: "dark" | "light" }) {
  const reduce = useReducedMotion();
  // Server and first client render match (hidden); the effect then decides
  // whether to play the intro or show the stack at once.
  const [phase, setPhase] = useState<"pending" | "intro" | "shown">("pending");

  const decided = useRef<Phase | null>(null);
  useEffect(() => {
    // Decide once per mount (effects can run twice in development).
    if (!decided.current) {
      let seen = false;
      try {
        seen = sessionStorage.getItem(INTRO_KEY) === "1";
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch {
        /* private mode: play it */
      }
      decided.current = reduce || seen ? "shown" : "intro";
    }
    setPhase(reduce ? "shown" : decided.current);
  }, [reduce]);

  return (
    <>
      <noscript>
        <style>{`.book-stack-item{opacity:1!important;transform:none!important;filter:none!important}`}</style>
      </noscript>
      <div className="md:hidden">
        <VerticalStack books={books} phase={phase} />
      </div>
      <div className="hidden md:block">
        <HorizontalStack books={books} phase={phase} tone={tone} />
      </div>
    </>
  );
}

type Phase = "pending" | "intro" | "shown";

function useOpen() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [opening, setOpening] = useState<string | null>(null);
  const open = (e: React.MouseEvent<HTMLAnchorElement>, b: StackBook) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (reduce) return router.push(b.href);
    setOpening(b.slug);
    window.setTimeout(() => router.push(b.href), 380);
  };
  return { opening, open };
}

function flight(phase: Phase, i: number, from: { x?: number; y?: number }) {
  return {
    initial: { opacity: 0, x: from.x ?? 0, y: from.y ?? 0, filter: "blur(14px)" },
    animate: phase === "pending" ? undefined : { opacity: 1, x: 0, y: 0, filter: "blur(0px)" },
    transition: phase === "intro" ? { duration: 1.05, delay: 0.15 + i * 0.11, ease: EASE } : { duration: 0 },
  };
}

/* ---------- Phones: books lie back and stack down the page ---------- */

const V = { w: 272, ratio: 1.5, tilt: 62, gap: 132, edge: 30 };

function VerticalStack({ books, phase }: { books: StackBook[]; phase: Phase }) {
  const { opening, open } = useOpen();
  const h = V.w * V.ratio;
  const lying = h * Math.cos((V.tilt * Math.PI) / 180); // on-screen depth of a tilted book (approx.)
  const lift = h - lying; // empty space above each book after tilting about its bottom edge
  const height = (books.length - 1) * V.gap + lying + V.edge + 70;
  return (
    <ul role="list" className="relative mx-auto w-full max-w-[22rem]" style={{ height, marginTop: 8 }}>
      {books.map((b, i) => (
        <motion.li
          key={b.slug}
          className="book-stack-item absolute inset-x-0 flex justify-center"
          style={{ top: i * V.gap - lift, zIndex: books.length - i, perspective: "1100px", perspectiveOrigin: "50% 75%" }}
          {...flight(phase, i, { y: 520 })}
        >
          <a
            href={b.href}
            onClick={(e) => open(e, b)}
            aria-label={`${b.title}, ${b.meta}`}
            className="group block rounded-lg [transform-style:preserve-3d] focus-visible:outline-offset-[10px]"
          >
            <div
              className="relative [transform-style:preserve-3d] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:[transform:rotateX(50deg)_translateZ(18px)] group-focus-visible:[transform:rotateX(50deg)_translateZ(18px)]"
              style={{ width: V.w, height: h, transformOrigin: "50% 100%", transform: opening === b.slug ? "rotateX(8deg) translateZ(60px)" : `rotateX(${V.tilt}deg)` }}
            >
              <Cover book={b} />
              {/* Near edge, facing the reader: the label strip */}
              <div
                className={`absolute inset-x-0 top-full flex items-center gap-3 rounded-b-md px-3 ${edgeTone(b)}`}
                style={{ height: V.edge, transformOrigin: "50% 0", transform: "rotateX(-90deg)" }}
              >
                <span className="truncate font-display text-[0.78rem] font-bold">{b.title}</span>
                <span className="ml-auto shrink-0 text-[0.7rem] opacity-75">{b.meta}</span>
              </div>
            </div>
          </a>
        </motion.li>
      ))}
    </ul>
  );
}

/* ---------- Larger screens: books stand and run sideways, spines facing you ---------- */

const H = { w: 270, ratio: 1.5, turn: -50, gap: 165, spine: 36 };

function HorizontalStack({ books, phase, tone }: { books: StackBook[]; phase: Phase; tone: "dark" | "light" }) {
  const { opening, open } = useOpen();
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const h = H.w * H.ratio;
  const width = (books.length - 1) * H.gap + H.w + 240;

  // A vertical wheel scrolls the row sideways (the rest of the page is short).
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0;
      if (atStart || atEnd) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const shown = books.find((b) => b.slug === active) ?? books[0];

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto overflow-y-hidden pb-6 [scrollbar-width:thin]" style={{ scrollbarColor: tone === "dark" ? "rgb(255 255 255 / 0.25) transparent" : "rgb(0 0 0 / 0.2) transparent" }}>
        <ul role="list" className="relative mx-auto" style={{ width, height: h + 90 }}>
          {books.map((b, i) => {
            const lifted = active === b.slug || opening === b.slug;
            return (
              <motion.li
                key={b.slug}
                className="book-stack-item absolute top-10"
                style={{ left: 120 + i * H.gap, zIndex: lifted ? 100 : i, perspective: "1400px", perspectiveOrigin: "50% 40%" }}
                {...flight(phase, i, { x: 700 })}
              >
                <a
                  href={b.href}
                  onClick={(e) => open(e, b)}
                  onMouseEnter={() => setActive(b.slug)}
                  onFocus={() => setActive(b.slug)}
                  aria-label={`${b.title}, ${b.meta}`}
                  className="block rounded-lg [transform-style:preserve-3d] focus-visible:outline-offset-[10px]"
                >
                  <div
                    className="relative [transform-style:preserve-3d] transition-transform duration-500 ease-[var(--ease-out-soft)]"
                    style={{
                      width: H.w,
                      height: h,
                      transformOrigin: "0 50%",
                      transform: opening === b.slug ? "rotateY(-4deg) translateZ(90px)" : lifted ? "rotateY(-24deg) translateZ(40px) translateY(-14px)" : `rotateY(${H.turn}deg)`,
                    }}
                  >
                    <Cover book={b} />
                    {/* Spine, on the near (left) edge */}
                    <div
                      className={`absolute top-0 right-full flex h-full items-center justify-center rounded-l-[3px] ${edgeTone(b)}`}
                      style={{ width: H.spine, transformOrigin: "100% 50%", transform: "rotateY(90deg)" }}
                    >
                      <span className="max-h-[90%] truncate font-display text-[0.8rem] font-bold [writing-mode:vertical-rl]">{b.title}</span>
                    </div>
                  </div>
                </a>
              </motion.li>
            );
          })}
        </ul>
      </div>
      {shown && (
        <div className="mt-2 flex min-h-20 flex-wrap items-end gap-x-6 gap-y-2" aria-live="polite">
          <div>
            <p className="font-display text-[1.7rem] leading-tight font-extrabold tracking-[-0.02em]">{shown.title}</p>
            <p className={`mt-1 ${tone === "dark" ? "text-on-panel-muted" : "text-muted"}`}>{shown.meta}</p>
          </div>
          <div className={`mb-2 h-1.5 w-48 overflow-hidden rounded-full ${tone === "dark" ? "bg-white/15" : "bg-black/10"}`} aria-hidden="true">
            <div className={`h-full rounded-full ${tone === "dark" ? "bg-gold" : "bg-gold-deep"}`} style={{ width: `${shown.progress}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Shared pieces ---------- */

function edgeTone(b: StackBook) {
  // Generated covers take their darkest hill colour; uploaded covers a neutral ink.
  return b.imageUrl ? "bg-[#2a2723] text-[#f3f0e8]" : `cover-${b.theme} bg-[var(--hill-c)] text-[var(--sky-a)]`;
}

function Cover({ book }: { book: StackBook }) {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-[3px_8px_8px_3px] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)] [backface-visibility:hidden]">
      {book.imageUrl ? (
        // Uploaded covers are shown exactly as designed (no title overlay).
        <Image src={book.imageUrl} alt="" fill sizes="280px" className="object-cover" />
      ) : (
        <CourseArt title={book.title} slug={book.slug} theme={book.theme} titleSize="md" className="size-full" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.22)_0%,rgb(255_255_255/0)_40%,rgb(0_0_0/0)_70%,rgb(0_0_0/0.18)_100%)]" />
    </div>
  );
}
