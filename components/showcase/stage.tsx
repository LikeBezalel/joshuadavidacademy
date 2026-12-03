"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  usePresence,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { onColor, toOklab } from "@/lib/course-identity";
import { ArcCarousel, SNAP, WRAP_FROM, wrapOffset } from "./arc-carousel";
import { Book3D, REST, type BookInfo } from "./book-3d";
import { CoverFace } from "./cover-face";
import type { StageCourse } from "./types";

/* ---------- Motion vocabulary ---------- */

const IN_OUT = [0.65, 0, 0.35, 1] as const; // travel: starts and lands softly
const OUT = [0.22, 1, 0.36, 1] as const; // arrivals
const AWAY = [0.5, 0, 0.75, 0] as const; // departures: gathers speed as it leaves

const CREAM = "#f3f0e8";
const HOME_INK = { text: "#141311", muted: "#5e5a52", line: "rgb(20 19 17 / 0.2)", chip: "rgb(20 19 17 / 0.06)", solidBg: "#141311", solidText: CREAM };
const SELECTED_KEY = "jda:showcase";

/* ---------- Views and transition plans ---------- */

type View = { kind: "home" } | { kind: "course"; slug: string } | { kind: "none" };
type Enter = { kind: "rect"; rect: DOMRect } | { kind: "from-left" } | { kind: "from-right" } | { kind: "rise" } | { kind: "none" };
type Exit = "home" | "to-left" | "to-right" | "fade";
type Plan = { enter: Enter; exit: Exit };

function viewOf(path: string, slugs: Set<string>): View {
  if (path === "/") return { kind: "home" };
  const m = /^\/courses\/([^/]+)\/?$/.exec(path);
  const slug = m ? decodeURIComponent(m[1]!) : null;
  return slug && slugs.has(slug) ? { kind: "course", slug } : { kind: "none" };
}
const hrefOf = (v: View) => (v.kind === "course" ? `/courses/${v.slug}` : "/");
const same = (a: View, b: View) => a.kind === b.kind && (a.kind !== "course" || (b.kind === "course" && a.slug === b.slug));

type Props = { courses: StageCourse[]; signedIn: boolean; canBuy: boolean; children: React.ReactNode };

/**
 * The homepage and every course page are one continuous stage. On "/", the
 * covers stand on an arc; opening one carries that cover forward into a 3D
 * book on the course's own colour while the others leave along the curve.
 * Going back reverses it and leaves the same course centred. Moving between
 * courses swaps the book for the next-course preview. URLs, the back button
 * and direct links all work: the view follows the pathname, and the stage
 * only starts animating early when it caused the navigation itself.
 */
export function Stage({ courses, signedIn, canBuy, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const reduce = !!useReducedMotion();
  const n = courses.length;
  const wraps = n >= WRAP_FROM;
  const slugs = useMemo(() => new Set(courses.map((c) => c.slug)), [courses]);
  const indexOf = (slug: string) => courses.findIndex((c) => c.slug === slug);
  const norm = (i: number) => (wraps ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));

  const [view, setView] = useState<View>(() => viewOf(pathname, slugs));
  const viewRef = useRef(view);
  const featured = courses.findIndex((c) => c.featured);
  const startIndex = Math.max(0, view.kind === "course" ? indexOf(view.slug) : featured >= 0 ? featured : Math.floor((n - 1) / 2));
  const pos = useMotionValue(startIndex);
  const [active, setActive] = useState(startIndex);
  const spread = useMotionValue(view.kind === "home" ? 1 : 2.6);
  const fade = useMotionValue(view.kind === "home" ? 1 : 0);
  const [hiddenSlug, setHiddenSlug] = useState<string | null>(view.kind === "course" ? view.slug : null);
  const [flipped, setFlipped] = useState(false);
  const [intro, setIntro] = useState(false); // false until the stage first moves (direct loads appear at rest)
  const plan = useRef<Plan>({ enter: { kind: "none" }, exit: "fade" });
  const pending = useRef<{ path: string; at: number } | null>(null);
  const busyUntil = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const previewFace = useRef<HTMLDivElement>(null);
  // Hydrated: interactions are live (tests wait for this).
  useEffect(() => root.current?.setAttribute("data-ready", ""), []);

  // Centred index follows the continuous position.
  useEffect(() => pos.on("change", (p) => setActive(norm(Math.round(p)))), [pos, n, wraps]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remember the selection for this tab, and restore it when the homepage is reopened.
  useLayoutEffect(() => {
    if (viewRef.current.kind !== "home") return;
    try {
      const i = indexOf(sessionStorage.getItem(SELECTED_KEY) ?? "");
      if (i >= 0) pos.jump(i);
    } catch {
      /* storage unavailable */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (view.kind !== "home" || !courses[active]) return;
    try {
      sessionStorage.setItem(SELECTED_KEY, courses[active]!.slug);
    } catch {
      /* storage unavailable */
    }
  }, [active, view.kind, courses]);

  const busy = () => performance.now() < busyUntil.current;
  const hold = (ms: number) => {
    busyUntil.current = performance.now() + (reduce ? 350 : ms);
  };
  const toTop = () => {
    if (window.scrollY > 4) window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
  };
  const faceRect = (i: number) => root.current?.querySelector(`[data-index="${i}"] [data-face]`)?.getBoundingClientRect() ?? null;

  function go(to: View, how: Plan) {
    plan.current = how;
    setIntro(true);
    if (to.kind === "course") {
      pos.stop();
      pos.jump(indexOf(to.slug));
      setHiddenSlug(to.slug);
      setFlipped(false);
    }
    viewRef.current = to;
    setView(to);
  }
  function navigate(to: View, how: Plan) {
    go(to, how);
    const href = hrefOf(to);
    pending.current = { path: href, at: performance.now() };
    router.push(href, { scroll: false });
  }

  /* ---- Actions ---- */

  // Where the carousel is heading, so quick repeated presses add up.
  const aim = useRef<number | null>(null);
  function glide(target: number) {
    aim.current = target;
    void animate(pos, target, reduce ? { duration: 0 } : SNAP).then(() => {
      if (aim.current === target) aim.current = null;
    });
  }
  function select(i: number) {
    const p = aim.current ?? pos.get();
    glide(wraps ? p + wrapOffset(i, p, n, true) : i);
  }
  /** Turn one step; returns the newly centred index (or null at an end). */
  function turn(dir: 1 | -1) {
    const t = (aim.current ?? Math.round(pos.get())) + dir;
    if (n < 2 || (!wraps && (t < 0 || t > n - 1))) return null;
    glide(t);
    return norm(t);
  }
  function open(i: number) {
    const c = courses[i];
    if (!c || busy()) return;
    const rect = faceRect(i);
    navigate({ kind: "course", slug: c.slug }, { enter: rect && !reduce ? { kind: "rect", rect } : { kind: "rise" }, exit: "fade" });
    hold(1100);
    toTop();
  }
  function goHome() {
    if (viewRef.current.kind !== "course") return router.push("/");
    if (busy()) return;
    navigate({ kind: "home" }, { enter: { kind: "none" }, exit: "home" });
    hold(1000);
    toTop();
  }
  function goTo(j: number, dir: 1 | -1) {
    const v = viewRef.current;
    if (v.kind !== "course" || busy()) return;
    const c = courses[j];
    if (!c || c.slug === v.slug) return;
    let enter: Enter = dir > 0 ? { kind: "from-right" } : { kind: "from-left" };
    const r = previewFace.current?.getBoundingClientRect();
    const nextIndex = (indexOf(v.slug) + 1) % n;
    if (dir > 0 && j === nextIndex && r && r.top > 0 && r.bottom < window.innerHeight && !reduce) enter = { kind: "rect", rect: r };
    navigate({ kind: "course", slug: c.slug }, { enter, exit: dir > 0 ? "to-left" : "to-right" });
    hold(950);
    toTop();
  }
  function step(dir: 1 | -1) {
    const v = viewRef.current;
    if (v.kind !== "course" || n < 2) return;
    goTo((indexOf(v.slug) + dir + n) % n, dir);
  }

  // Browser back/forward (and any navigation the stage didn't start).
  useEffect(() => {
    const p = pending.current;
    if (p) {
      if (p.path === pathname) {
        pending.current = null;
        return;
      }
      if (performance.now() - p.at < 4000) return; // still on its way
      pending.current = null;
    }
    const target = viewOf(pathname, slugs);
    const cur = viewRef.current;
    if (same(target, cur)) return;
    let how: Plan = { enter: { kind: "rise" }, exit: "fade" };
    if (cur.kind === "course" && target.kind === "home") how = { enter: { kind: "none" }, exit: "home" };
    else if (cur.kind === "home" && target.kind === "course") {
      const i = indexOf(target.slug);
      const rect = active === i ? faceRect(i) : null;
      how = { enter: rect && !reduce ? { kind: "rect", rect } : { kind: "rise" }, exit: "fade" };
    } else if (cur.kind === "course" && target.kind === "course") {
      const fwd = (indexOf(cur.slug) + 1) % n === indexOf(target.slug) || indexOf(target.slug) > indexOf(cur.slug);
      how = fwd ? { enter: { kind: "from-right" }, exit: "to-left" } : { enter: { kind: "from-left" }, exit: "to-right" };
    }
    go(target, how);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // The other covers leave along the curve, and come back the same way.
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current) {
      settled.current = true;
      return;
    }
    if (view.kind === "home") {
      animate(spread, 1, reduce ? { duration: 0 } : { duration: 1.05, delay: 0.2, ease: OUT });
      animate(fade, 1, { duration: reduce ? 0.3 : 0.75, delay: reduce ? 0 : 0.3 });
    } else {
      animate(spread, 2.6, reduce ? { duration: 0 } : { duration: 0.8, ease: AWAY });
      animate(fade, 0, { duration: reduce ? 0.2 : 0.5 });
    }
  }, [view.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // The book leans gently toward the cursor (fine pointers only).
  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const tiltX = useSpring(tx, { stiffness: 55, damping: 20 });
  const tiltY = useSpring(ty, { stiffness: 55, damping: 20 });
  useEffect(() => {
    tx.set(0);
    ty.set(0);
    if (view.kind !== "course" || reduce || !window.matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      tx.set(-((e.clientY / window.innerHeight) * 2 - 1) * 5);
      ty.set(((e.clientX / window.innerWidth) * 2 - 1) * 8);
    };
    const leave = () => {
      tx.set(0);
      ty.set(0);
    };
    window.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [view.kind, reduce, tx, ty]);

  // Arrow keys: turn the carousel on the homepage; previous/next course on a course. Escape returns.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")) return;
    const v = viewRef.current;
    if (v.kind === "home" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      if (turn(e.key === "ArrowRight" ? 1 : -1) !== null) e.preventDefault();
    } else if (v.kind === "course") {
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "Escape") goHome();
    }
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  /* ---- Colour ---- */

  const current = view.kind === "course" ? courses[indexOf(view.slug)] ?? null : null;
  const bg = current ? current.color : CREAM;
  const ink = current ? onColor(current.color) : HOME_INK;
  const isHome = view.kind === "home";

  return (
    <div
      ref={root}
      data-stage={view.kind}
      className="stage relative overflow-x-clip"
      style={{
        "--st-bg": toOklab(bg),
        "--st-text": toOklab(ink.text),
        "--st-muted": toOklab(ink.muted),
        "--st-line": toOklab(ink.line),
        "--st-chip": toOklab(ink.chip),
        "--st-solid": toOklab(ink.solidBg),
        "--st-solid-text": toOklab(ink.solidText),
      } as React.CSSProperties}
    >
      <StageHeader signedIn={signedIn} onHome={goHome} home={isHome} />
      <main id="main">
        <div className={`grid ${view.kind === "none" ? "hidden" : ""}`}>
          <HomeLayer
            courses={courses}
            active={active}
            pos={pos}
            spread={spread}
            fade={fade}
            hiddenSlug={hiddenSlug}
            wraps={wraps}
            shown={isHome}
            reduce={reduce}
            canBuy={canBuy}
            onSelect={select}
            onTurn={turn}
            onOpen={open}
            onDrag={(t) => (t === null ? (aim.current = null) : glide(t))}
          />
          <AnimatePresence initial={false}>
            {current && (
              <CourseLayer
                key="course"
                course={current}
                courses={courses}
                intro={intro}
                plan={plan}
                flipped={flipped}
                onFlip={() => setFlipped((f) => !f)}
                tiltX={tiltX}
                tiltY={tiltY}
                reduce={reduce}
                signedIn={signedIn}
                canBuy={canBuy}
                previewFace={previewFace}
                homeRect={() => faceRect(indexOf(current.slug))}
                onBookHome={() => setHiddenSlug(null)}
                onStep={step}
                onJump={(j) => goTo(j, j > indexOf(current.slug) ? 1 : -1)}
              />
            )}
          </AnimatePresence>
        </div>
        {children}
      </main>
    </div>
  );
}

/* ---------- Header ---------- */

function StageHeader({ signedIn, onHome, home }: { signedIn: boolean; onHome: () => void; home: boolean }) {
  const toHome = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onHome();
  };
  const pill = "font-display inline-flex min-h-11 items-center rounded-full px-4 text-[1rem] font-semibold transition-colors sm:px-5";
  const links = (
    <>
      <Link href="/" onClick={toHome} aria-current={home ? "page" : undefined} className={`${pill} st-solid`}>Courses</Link>
      <Link href="/library" className={`${pill} hover:bg-[var(--st-chip)]`}>Library</Link>
      <Link href="/listen" className={`${pill} hover:bg-[var(--st-chip)]`}>Listen</Link>
    </>
  );
  return (
    <header className="relative z-30">
      <div className="mx-auto flex max-w-[90rem] items-center gap-4 px-6 pt-5 pb-3 sm:px-10 sm:py-6">
        <Link href="/" onClick={toHome} aria-label="Joshua David Academy, home" className="font-display block text-[0.95rem] leading-[1.02] font-extrabold tracking-[-0.01em] uppercase">
          Joshua David<br />Academy
        </Link>
        <nav aria-label="Site" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full p-1 sm:flex st-chip">{links}</nav>
        <div className="ml-auto">
          {signedIn ? (
            <Link href="/account" aria-label="Account" className="st-solid grid size-11 place-items-center rounded-full">
              <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.2-3.6 4-5.2 7.5-5.2s6.3 1.6 7.5 5.2" /></svg>
            </Link>
          ) : (
            <Link href="/sign-in" className="st-line font-display inline-flex min-h-11 items-center rounded-full border px-5 font-semibold hover:bg-[var(--st-chip)]">Sign in</Link>
          )}
        </div>
      </div>
      <nav aria-label="Site" className="mx-auto flex w-fit items-center gap-1 rounded-full p-1 sm:hidden st-chip">{links}</nav>
    </header>
  );
}

/* ---------- Shared bits ---------- */

const solid = "st-solid font-display inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[1.05rem] font-bold transition-transform duration-300 ease-[var(--ease-out-soft)] hover:-translate-y-0.5";
const outline = "st-line font-display inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-6 text-[1.05rem] font-bold transition-colors hover:bg-[var(--st-chip)]";

function facts(c: StageCourse) {
  return [`${c.lessonCount} ${c.lessonCount === 1 ? "lesson" : "lessons"}`, c.runtime, "Watch or listen"].filter(Boolean).join(" · ");
}

function EnrollCta({ course, canBuy, fallback }: { course: StageCourse; canBuy: boolean; fallback?: React.ReactNode }) {
  if (course.access === "active") return <Link href={`/learn/${course.slug}`} className={solid}>Go to course</Link>;
  if (course.access === "paused") return <p className="font-bold">Access paused — please contact support.</p>;
  if (!canBuy) return fallback ?? <p className="st-muted font-bold">Enrollment opens soon.</p>;
  return (
    <form action="/api/checkout" method="post">
      <input type="hidden" name="courseId" value={course.id} />
      <button className={solid}>Enroll · {course.price}</button>
    </form>
  );
}

/* ---------- Homepage: headline, arc, selected course ---------- */

function HomeLayer({ courses, active, pos, spread, fade, hiddenSlug, wraps, shown, reduce, canBuy, onSelect, onTurn, onOpen, onDrag }: {
  courses: StageCourse[]; active: number; pos: MotionValue<number>; spread: MotionValue<number>; fade: MotionValue<number>;
  hiddenSlug: string | null; wraps: boolean; shown: boolean; reduce: boolean; canBuy: boolean;
  onSelect: (i: number) => void; onTurn: (dir: 1 | -1) => number | null; onOpen: (i: number) => void; onDrag: (target: number | null) => void;
}) {
  const c = courses[active];
  const text = (delayIn: number) => ({
    initial: false as const,
    animate: shown ? { opacity: 1, y: 0 } : { opacity: 0, y: -14 },
    transition: shown ? { duration: reduce ? 0.3 : 0.7, delay: reduce ? 0 : delayIn, ease: OUT } : { duration: reduce ? 0.2 : 0.35, ease: AWAY },
  });
  return (
    <section
      aria-label="Courses"
      inert={!shown}
      aria-hidden={!shown}
      className={`relative [grid-area:1/1] flex min-h-[calc(100svh-7.5rem)] flex-col items-center overflow-x-clip pb-10 sm:min-h-[calc(100svh-6.5rem)] [--cw:clamp(9rem,46vw,12rem)] [--r:calc(var(--cw)*5)] sm:[--cw:clamp(8.5rem,min(16vw,22svh),15rem)] ${shown ? "" : "pointer-events-none"}`}
    >
      <motion.h1 {...text(0.45)} className="relative z-10 mt-[clamp(1rem,4svh,2.5rem)] px-4 text-center text-[clamp(2.9rem,min(9.6vw,14svh),8.6rem)] leading-[0.92] font-extrabold tracking-[-0.06em]">
        Modern study.<span className="sr-only"> Timeless truth.</span>
      </motion.h1>
      {courses.length > 0 ? (
        <>
          <div className="relative mt-[clamp(1rem,3.5svh,2rem)] w-full">
            <ArcCarousel courses={courses} pos={pos} spread={spread} fade={fade} hiddenSlug={hiddenSlug} wraps={wraps} onSelect={onSelect} onTurn={onTurn} onOpen={onOpen} onDrag={onDrag} />
          </div>
          <motion.p {...text(0.5)} aria-hidden="true" className="pointer-events-none relative z-10 mt-[clamp(0.75rem,3svh,1.75rem)] px-4 text-center text-[clamp(2.9rem,min(9.6vw,14svh),8.6rem)] leading-[0.92] font-extrabold tracking-[-0.06em]">
            Timeless truth.
          </motion.p>
          <motion.div {...text(0.6)} className="relative z-10 mt-[clamp(1rem,3svh,1.75rem)] grid w-full max-w-xl justify-items-center px-6 text-center">
            <AnimatePresence initial={false} mode="popLayout">
              {c && (
                <motion.div
                  key={c.slug}
                  className="grid justify-items-center"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: OUT } }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}
                >
                  <h2 className="text-[clamp(1.55rem,2.6vw,2.2rem)] leading-[1.05] font-extrabold tracking-[-0.035em]" aria-live="polite">{c.title}</h2>
                  <p className="st-muted mt-1.5">{facts(c)}</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <EnrollCta
                      course={c}
                      canBuy={canBuy}
                      fallback={<button type="button" className={solid} onClick={() => onOpen(active)}>View course</button>}
                    />
                    {(c.access !== "none" || canBuy) && (
                      <button type="button" className={outline} onClick={() => onOpen(active)}>View course</button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </>
      ) : (
        <p className="st-muted mt-10 text-[1.2rem]">Courses are on their way. Check back soon.</p>
      )}
    </section>
  );
}

/* ---------- Course: the book, its details, and the way on ---------- */

function CourseLayer(props: {
  course: StageCourse; courses: StageCourse[]; intro: boolean; plan: React.RefObject<Plan>; flipped: boolean; onFlip: () => void;
  tiltX: MotionValue<number>; tiltY: MotionValue<number>; reduce: boolean; signedIn: boolean; canBuy: boolean;
  previewFace: React.RefObject<HTMLDivElement | null>; homeRect: () => DOMRect | null; onBookHome: () => void;
  onStep: (dir: 1 | -1) => void; onJump: (i: number) => void;
}) {
  const { course, courses, intro, plan, flipped, onFlip, tiltX, tiltY, reduce, signedIn, canBuy, previewFace, homeRect, onBookHome, onStep, onJump } = props;
  const [isPresent, safeToRemove] = usePresence();
  const slot = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const i = courses.findIndex((c) => c.slug === course.slug);
  const n = courses.length;
  const next = n > 1 ? courses[(i + 1) % n]! : null;
  const prev = n > 1 ? courses[(i - 1 + n) % n]! : null;

  const nav = (dir: 1 | -1) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onStep(dir);
  };
  const leaving = { animate: { opacity: isPresent ? 1 : 0 }, transition: { duration: isPresent ? 0 : 0.3 } };

  return (
    <section
      aria-label={course.title}
      className="relative z-10 [grid-area:1/1] grid min-h-[calc(100svh-7.5rem)] grid-cols-1 content-start gap-y-6 px-6 pb-10 [--bw:min(50vw,calc(40svh/1.5),15rem)] [grid-template-areas:'book'_'info'_'aside'_'way'] sm:min-h-[calc(100svh-6.5rem)] sm:px-10 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,0.62fr)] lg:content-center lg:gap-x-[clamp(2rem,5vw,5rem)] lg:pb-8 lg:[--bw:min(calc(56svh/1.5),23rem)] lg:[grid-template-areas:'info_book_aside'_'way_way_way']"
    >
      {/* The book */}
      <div className="flex justify-center pt-4 [grid-area:book] lg:pt-0">
        <div
          ref={slot}
          className="relative h-[calc(var(--bw)*1.5)] w-[var(--bw)] cursor-pointer touch-pan-y"
          aria-hidden="true"
          onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; }}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s || s.id !== e.pointerId) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) onStep(dx < 0 ? 1 : -1);
            else if (Math.abs(dx) < 6 && Math.abs(e.clientY - s.y) < 6) onFlip();
          }}
        >
          <AnimatePresence initial={false}>
            <BookActor
              key={course.slug}
              book={course}
              plan={plan}
              slot={slot}
              flipped={flipped}
              tiltX={tiltX}
              tiltY={tiltY}
              reduce={reduce}
              leaving={!isPresent}
              homeRect={homeRect}
              onHome={() => {
                onBookHome();
                safeToRemove?.();
              }}
            />
          </AnimatePresence>
        </div>
      </div>

      {/* Title, facts and the main actions */}
      <motion.div {...leaving} className="grid [grid-area:info] lg:self-center">
        <AnimatePresence initial={intro}>
          <Details key={course.slug} course={course} reduce={reduce} signedIn={signedIn} canBuy={canBuy} prev={prev} next={next} nav={nav} />
        </AnimatePresence>
      </motion.div>

      {/* Price and the back cover */}
      <motion.div {...leaving} className="grid [grid-area:aside] lg:self-center">
        <AnimatePresence initial={intro}>
          <motion.div
            key={course.slug}
            className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 [grid-area:1/1] lg:flex-col lg:items-end lg:text-right"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.6, delay: reduce ? 0 : 0.7, ease: OUT } }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
          >
            {course.access === "active" ? (
              <p className="font-display text-[1.6rem] font-extrabold tracking-[-0.03em]">In your library</p>
            ) : (
              <div className="flex items-baseline gap-3 lg:block">
                <p className="font-display text-[clamp(2.4rem,4vw,3.6rem)] leading-none font-extrabold tracking-[-0.04em]">{course.price}</p>
                <p className="st-muted lg:mt-2">Lifetime access</p>
              </div>
            )}
            <button type="button" aria-pressed={flipped} onClick={onFlip} className="inline-flex min-h-11 items-center gap-2 font-bold underline decoration-[var(--st-line)] underline-offset-[6px] hover:decoration-current lg:mt-4">
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5" /></svg>
              {flipped ? "See the front" : "Read the back"}
            </button>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Where you are, and the next course */}
      <motion.div {...leaving} className="flex items-end justify-between gap-6 [grid-area:way]">
        <Dots courses={courses} current={i} onJump={onJump} />
        <AnimatePresence initial={intro} mode="popLayout">
          {next && (
            <motion.div
              key={next.slug}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.6, delay: reduce ? 0 : 0.95, ease: OUT } }}
              exit={{ opacity: 0, transition: { duration: 0 } }}
            >
              <Link href={`/courses/${next.slug}`} onClick={nav(1)} className="group flex items-center gap-4 rounded-xl lg:flex-col lg:items-end lg:gap-3">
                <span className="order-2 text-right text-[0.95rem] font-semibold lg:order-none lg:hidden">Next<span className="st-muted block font-normal">{next.title}</span></span>
                <div ref={previewFace} className="relative aspect-[2/3] w-[3.6rem] shrink-0 transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:-translate-y-1.5 lg:w-[4.75rem]">
                  <div className="absolute inset-0 shadow-[0_18px_30px_-14px_rgb(0_0_0/0.6)] book-corners" />
                  <CoverFace cover={next} />
                </div>
                <span className="hidden text-[0.95rem] font-semibold lg:block">Next: {next.title}</span>
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </section>
  );
}

function Details({ course, reduce, signedIn, canBuy, prev, next, nav }: {
  course: StageCourse; reduce: boolean; signedIn: boolean; canBuy: boolean; prev: StageCourse | null; next: StageCourse | null;
  nav: (dir: 1 | -1) => (e: React.MouseEvent) => void;
}) {
  const preview = course.previewLessonId ? `/learn/${course.slug}/${course.previewLessonId}` : null;
  const item = {
    hidden: { opacity: 0, y: 18 },
    shown: { opacity: 1, y: 0, transition: { duration: 0.65, ease: OUT } },
  };
  const arrow = "st-chip grid size-11 place-items-center rounded-full transition-colors hover:bg-[var(--st-line)]";
  return (
    <motion.div
      className="[grid-area:1/1] text-center lg:text-left"
      initial="hidden"
      animate="shown"
      exit={{ opacity: 0, y: -10, transition: { duration: 0.28, ease: AWAY } }}
      variants={{ hidden: {}, shown: { transition: { delayChildren: reduce ? 0 : 0.5, staggerChildren: reduce ? 0 : 0.06 } } }}
    >
      {prev && next && (
        <motion.div variants={item} className="mb-8 hidden gap-2 lg:flex">
          <Link href={`/courses/${prev.slug}`} onClick={nav(-1)} aria-label={`Previous course: ${prev.title}`} className={arrow}>
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m14.5 6-6 6 6 6" /></svg>
          </Link>
          <Link href={`/courses/${next.slug}`} onClick={nav(1)} aria-label={`Next course: ${next.title}`} className={arrow}>
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m9.5 6 6 6-6 6" /></svg>
          </Link>
        </motion.div>
      )}
      <motion.p variants={item} className="st-muted text-[0.85rem] font-bold tracking-[0.16em] uppercase">Course · {course.lessonCount} {course.lessonCount === 1 ? "lesson" : "lessons"}</motion.p>
      <motion.h1 variants={item} className="mt-3 text-[clamp(2.5rem,4.6vw,4.6rem)] leading-[0.95] font-extrabold tracking-[-0.045em] text-balance">{course.title}</motion.h1>
      {course.subtitle && <motion.p variants={item} className="st-muted mx-auto mt-4 max-w-xl text-[1.25rem] lg:mx-0">{course.subtitle}</motion.p>}
      <motion.p variants={item} className="mt-5 font-bold">{facts(course)}</motion.p>
      <motion.div variants={item} className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
        <EnrollCta course={course} canBuy={canBuy} />
        {course.access === "none" && preview && (
          <Link href={signedIn ? preview : `/sign-in?next=${encodeURIComponent(preview)}`} className={outline}>
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5Z" /></svg>
            Watch a free lesson
          </Link>
        )}
      </motion.div>
      {course.access === "none" && canBuy && <motion.p variants={item} className="st-muted mt-4 text-[0.95rem]">One-time payment. Secure checkout by Stripe. Promo codes accepted.</motion.p>}
    </motion.div>
  );
}

function Dots({ courses, current, onJump }: { courses: StageCourse[]; current: number; onJump: (i: number) => void }) {
  if (courses.length < 2) return <span />;
  if (courses.length > 9) {
    return <p className="st-muted tabular text-[0.95rem] font-semibold">{current + 1} / {courses.length}</p>;
  }
  return (
    <nav aria-label="All courses">
      <ol className="flex items-center">
        {courses.map((c, j) => (
          <li key={c.slug}>
            <Link
              href={`/courses/${c.slug}`}
              aria-label={c.title}
              aria-current={j === current ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onJump(j);
              }}
              className="grid h-8 place-items-center px-1.5"
            >
              <span className={`block h-1.5 rounded-full transition-all duration-500 ease-[var(--ease-out-soft)] ${j === current ? "w-6 bg-current" : "w-1.5 bg-[var(--st-line)]"}`} />
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ---------- The book on stage ---------- */

function BookActor({ book, plan, slot, flipped, tiltX, tiltY, reduce, leaving, homeRect, onHome }: {
  book: BookInfo; plan: React.RefObject<Plan>; slot: React.RefObject<HTMLDivElement | null>; flipped: boolean;
  tiltX: MotionValue<number>; tiltY: MotionValue<number>; reduce: boolean; leaving: boolean;
  homeRect: () => DOMRect | null; onHome: () => void;
}) {
  const [isPresent, safeToRemove] = usePresence();
  const me = useRef<HTMLDivElement>(null);
  // The slot is the parent element. (Its own ref isn't attached yet when a child's layout effect runs.)
  const slotBox = () => (me.current?.parentElement ?? slot.current)?.getBoundingClientRect();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const s = useMotionValue(1);
  const o = useMotionValue(1);
  const ry = useMotionValue(REST);
  const flip = useMotionValue(0);
  const engage = useMotionValue(1); // how much the cursor tilt applies
  const shadow = useMotionValue(1);
  const rotateY = useTransform([ry, flip, tiltY, engage], ([a, b, c, d]: number[]) => a! + b! + c! * d!);
  const rotateX = useTransform([tiltX, engage], ([a, d]: number[]) => a! * d!);
  const shadowOpacity = useTransform(shadow, (v) => v * 0.5);

  // Arrive.
  useLayoutEffect(() => {
    const enter = plan.current.enter;
    const box = slotBox();
    if (enter.kind === "none" || !box) return;
    if (reduce) {
      o.set(0);
      animate(o, 1, { duration: 0.4 });
      return;
    }
    if (enter.kind === "rect") {
      // FLIP: start exactly where the flat cover was, then travel and turn into a book.
      const r = enter.rect;
      x.set(r.left + r.width / 2 - (box.left + box.width / 2));
      y.set(r.top + r.height / 2 - (box.top + box.height / 2));
      s.set(r.width / box.width);
      ry.set(0);
      engage.set(0);
      shadow.set(0);
      const travel = { duration: 1.0, ease: IN_OUT, delay: plan.current.exit === "fade" ? 0 : 0.12 };
      animate(x, 0, travel);
      animate(y, 0, travel);
      animate(s, 1, travel);
      animate(ry, REST, { duration: 0.95, delay: travel.delay + 0.3, ease: IN_OUT });
      animate(shadow, 1, { duration: 0.7, delay: 0.55 });
      animate(engage, 1, { duration: 1.2, delay: 1 });
    } else if (enter.kind === "from-right" || enter.kind === "from-left") {
      const side = enter.kind === "from-right" ? 1 : -1;
      x.set(side * window.innerWidth * 0.5);
      ry.set(REST - side * 70);
      o.set(0);
      const arrive = { duration: 0.95, delay: 0.18, ease: OUT };
      animate(x, 0, arrive);
      animate(ry, REST, arrive);
      animate(o, 1, { duration: 0.45, delay: 0.18 });
    } else {
      y.set(36);
      s.set(0.96);
      o.set(0);
      ry.set(REST - 12);
      const rise = { duration: 1.1, ease: OUT };
      animate(y, 0, rise);
      animate(s, 1, rise);
      animate(ry, REST, rise);
      animate(o, 1, { duration: 0.6 });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Read the back: the book turns past its spine.
  useEffect(() => {
    animate(flip, flipped ? 180 - 2 * REST : 0, reduce ? { duration: 0 } : { duration: 1.15, ease: IN_OUT });
  }, [flipped, reduce, flip]);

  async function leave(how: Exit) {
    if (reduce) {
      await animate(o, 0, { duration: 0.3 });
      return;
    }
    animate(engage, 0, { duration: 0.35 });
    if (how === "home") {
      const box = slotBox();
      const r = homeRect();
      if (!box || !r) {
        await animate(o, 0, { duration: 0.35 });
        return;
      }
      const travel = { duration: 0.9, ease: IN_OUT };
      animate(shadow, 0, { duration: 0.35 });
      animate(flip, 0, { duration: 0.7, ease: IN_OUT });
      animate(ry, 0, { duration: 0.75, ease: IN_OUT });
      await Promise.all([
        animate(x, r.left + r.width / 2 - (box.left + box.width / 2), travel),
        animate(y, r.top + r.height / 2 - (box.top + box.height / 2), travel),
        animate(s, r.width / box.width, travel),
      ]);
      return;
    }
    if (how === "to-left" || how === "to-right") {
      // Turns away and slides off, smaller, as if set down further back.
      const side = how === "to-left" ? -1 : 1;
      const away = { duration: 0.7, ease: [0.4, 0, 0.7, 0.2] as const };
      animate(shadow, 0, { duration: 0.25 });
      animate(ry, REST - side * 70, away);
      animate(s, 0.82, away);
      animate(o, 0, { duration: 0.3, delay: 0.3 });
      await animate(x, side * window.innerWidth * 0.6, away);
      return;
    }
    await animate(o, 0, { duration: 0.35 });
  }

  // Replaced by another book.
  useEffect(() => {
    if (isPresent) return;
    void leave(plan.current.exit).then(() => safeToRemove?.());
  }, [isPresent]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back to the carousel: land on the centred cover, then hand over to it.
  useEffect(() => {
    if (!leaving) return;
    void leave("home").then(onHome);
  }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <motion.div ref={me} className="absolute inset-0 will-change-transform" style={{ x, y, scale: s, opacity: o }}>
      <motion.div className="pointer-events-none absolute top-[97%] left-[4%] h-[8%] w-[92%] rounded-[50%] bg-black blur-2xl" style={{ opacity: shadowOpacity }} />
      <Book3D book={book} rotateX={rotateX} rotateY={rotateY} priority />
    </motion.div>
  );
}
