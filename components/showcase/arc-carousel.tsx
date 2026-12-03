"use client";

import Link from "next/link";
import { motion, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { CoverFace, type CoverInfo } from "./cover-face";

/** Angle between neighbouring cards on the arc. */
const STEP = 12.5;
/** Up to this many cards each side are drawn; further ones are hidden. */
const SIDE = 4;
/** From this many courses the arc wraps round (with two it has ends). */
export const WRAP_FROM = 3;

/** Critically damped: settles without overshoot (no bounce). */
export const SNAP = { type: "spring", stiffness: 170, damping: 26, mass: 1 } as const;

export function wrapOffset(i: number, p: number, n: number, wraps: boolean) {
  const d = i - p;
  return wraps ? d - n * Math.round(d / n) : d;
}

type Props = {
  courses: CoverInfo[];
  /** Continuous position: 2 means the third course is centred. */
  pos: MotionValue<number>;
  /** 1 on the homepage; larger values push the side cards out along the curve. */
  spread: MotionValue<number>;
  /** Opacity of the side cards. */
  fade: MotionValue<number>;
  /** The centred card is hidden while the 3D book stands in for it. */
  hiddenSlug: string | null;
  wraps: boolean;
  /** Snap to a card (wrapping takes the short way round). */
  onSelect: (i: number) => void;
  /** Turn one step; returns the new centred index, or null at an end. */
  onTurn: (dir: 1 | -1) => number | null;
  /** A drag began (null) or ended and should settle on this position. */
  onDrag: (target: number | null) => void;
  /** Open the centred course. */
  onOpen: (i: number) => void;
};

/**
 * The homepage fan: covers stand on a large arc, the selected one upright in
 * the centre, the rest turning and shrinking along the curve. Drag or swipe,
 * click a neighbour, or use the arrow keys. Each cover is a real link to its
 * course; only the centred one is in the tab order (roving tabindex).
 */
export function ArcCarousel({ courses, pos, spread, fade, hiddenSlug, wraps, onSelect, onTurn, onOpen, onDrag }: Props) {
  const band = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: number; moved: boolean; samples: { t: number; x: number }[]; id: number } | null>(null);
  const n = courses.length;
  const clamp = (v: number) => (wraps ? v : Math.min(n - 1, Math.max(0, v)));

  function spacing() {
    const w = band.current?.querySelector<HTMLElement>("[data-card]")?.offsetWidth ?? 240;
    return w * 1.08;
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 || n < 2) return;
    pos.stop();
    drag.current = { x: e.clientX, y: e.clientY, start: pos.get(), moved: false, samples: [{ t: e.timeStamp, x: e.clientX }], id: e.pointerId };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      if (Math.abs(e.clientY - d.y) > Math.abs(dx)) {
        drag.current = null; // a vertical swipe scrolls the page
        return;
      }
      d.moved = true;
      onDrag(null);
      band.current?.setPointerCapture(e.pointerId);
    }
    let next = d.start - dx / spacing();
    if (!wraps) {
      // Rubber band past the ends.
      if (next < 0) next = next * 0.35;
      if (next > n - 1) next = n - 1 + (next - (n - 1)) * 0.35;
    }
    pos.set(next);
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 6) d.samples.shift();
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const first = d.samples[0]!;
    const last = d.samples[d.samples.length - 1]!;
    const v = (last.x - first.x) / Math.max(16, last.t - first.t); // px per ms
    const projected = pos.get() - (v * 220) / spacing();
    onDrag(clamp(Math.round(projected)));
    // Swallow the click that follows a drag.
    const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  }

  return (
    <div
      ref={band}
      className="relative isolate mx-auto h-[calc(var(--cw)*1.5)] w-full touch-pan-y select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="group"
      aria-roledescription="carousel"
      aria-label="Courses"
    >
      {/* The pale arc the covers stand on. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -z-10 rounded-full bg-[#e9e3d5]"
        style={{
          opacity: fade,
          left: "50%",
          top: "calc(var(--cw) * 0.75 + var(--r))",
          width: "calc((var(--r) + var(--cw) * 1.05) * 2)",
          height: "calc((var(--r) + var(--cw) * 1.05) * 2)",
          translateX: "-50%",
          translateY: "-50%",
        }}
      />
      {courses.map((c, i) => (
        <Card
          key={c.slug}
          cover={c}
          index={i}
          count={n}
          pos={pos}
          spread={spread}
          fade={fade}
          wraps={wraps}
          hidden={hiddenSlug === c.slug}
          onActivate={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            const off = wrapOffset(i, pos.get(), n, wraps);
            if (Math.abs(off) < 0.5) onOpen(i);
            else onSelect(i);
          }}
          onKey={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              e.stopPropagation();
              const idx = onTurn(e.key === "ArrowRight" ? 1 : -1);
              if (idx === null) return;
              // Keep focus on the centred card.
              requestAnimationFrame(() => band.current?.querySelector<HTMLElement>(`[data-index="${idx}"] a`)?.focus({ preventScroll: true }));
            }
          }}
        />
      ))}
    </div>
  );
}

function Card({ cover, index, count, pos, spread, fade, wraps, hidden, onActivate, onKey }: {
  cover: CoverInfo; index: number; count: number; pos: MotionValue<number>; spread: MotionValue<number>; fade: MotionValue<number>;
  wraps: boolean; hidden: boolean; onActivate: (e: React.MouseEvent) => void; onKey: (e: React.KeyboardEvent) => void;
}) {
  const offset = useTransform(pos, (p) => wrapOffset(index, p, count, wraps));
  const rotate = useTransform([offset, spread], ([o, s]: number[]) => `rotate(${o! * s! * STEP}deg)`);
  const scale = useTransform(offset, (o) => 1 - Math.min(Math.abs(o), SIDE) * 0.045);
  const opacity = useTransform([offset, fade], ([o, f]: number[]) => {
    const a = Math.abs(o!);
    if (a < 0.5) return hidden ? 0 : 1;
    const edge = a <= SIDE - 1 ? 1 : Math.max(0, SIDE - a); // fade out at the far ends
    // Where the ring wraps (opposite the centre) a card changes sides: fade it there.
    const seam = wraps ? Math.min(1, Math.max(0, (count / 2 - a) / 0.5)) : 1;
    return edge * seam * f!;
  });
  const zIndex = useTransform(offset, (o) => 100 - Math.round(Math.abs(o) * 10));
  const visibility = useTransform(offset, (o) => (Math.abs(o) > SIDE + 0.5 ? "hidden" : "visible"));
  const tab = useTransform(offset, (o): number => (Math.abs(o) < 0.5 ? 0 : -1));

  return (
    <motion.div
      data-index={index}
      className="absolute top-0 left-1/2 ml-[calc(var(--cw)/-2)] h-[calc(var(--cw)*1.5)] w-[var(--cw)] origin-[50%_calc(50%+var(--r))]"
      style={{ transform: rotate, opacity, zIndex, visibility }}
    >
      <motion.div className="size-full" style={{ scale }}>
        <CardLink cover={cover} tab={tab} onActivate={onActivate} onKey={onKey} />
      </motion.div>
    </motion.div>
  );
}

function CardLink({ cover, tab, onActivate, onKey }: { cover: CoverInfo; tab: MotionValue<number>; onActivate: (e: React.MouseEvent) => void; onKey: (e: React.KeyboardEvent) => void }) {
  return (
    <Link
      href={`/courses/${cover.slug}`}
      data-card
      draggable={false}
      onClick={onActivate}
      onKeyDown={onKey}
      tabIndex={tab.get()}
      ref={(el) => {
        if (!el) return;
        // Roving tabindex without re-rendering on every frame.
        const unsub = tab.on("change", (v) => el.setAttribute("tabindex", String(v)));
        return unsub;
      }}
      aria-label={cover.title}
      className="group block size-full rounded-md focus-visible:outline-offset-8"
    >
      <span className="block size-full transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:-translate-y-2.5 group-hover:scale-[1.035]">
        <span data-face className="relative block size-full shadow-[0_28px_44px_-22px_rgb(64_44_20/0.55)] book-corners">
          <CoverFace cover={cover} />
        </span>
      </span>
    </Link>
  );
}
