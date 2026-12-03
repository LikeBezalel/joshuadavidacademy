"use client";

import Image from "next/image";
import { motion, useTransform, type MotionValue } from "motion/react";
import { onColor } from "@/lib/course-identity";
import { COVER_SIZES, CoverFace, type CoverInfo } from "./cover-face";

export type BookInfo = CoverInfo & { color: string; spineUrl: string | null; backUrl: string | null; subtitle: string | null; description: string | null };

/** Resting turn: enough to show the spine. "Read the back" turns to 180 − REST, so the spine passes the reader on the way. */
export const REST = 21;

/**
 * A printed book in CSS 3D: front, back, spine, page edges, top and bottom.
 * Size comes from --bw (width) on an ancestor; height is 1.5× and thickness
 * 7.5% of the width. Rotation is driven from outside (cursor, flip, transitions).
 */
export function Book3D({ book, rotateX, rotateY, priority }: { book: BookInfo; rotateX: MotionValue<number>; rotateY: MotionValue<number>; priority?: boolean }) {
  // Light from the upper left: the sheen slides across the cover as it turns.
  const sheenX = useTransform(rotateY, [-40, 0, 40], ["-38%", "-18%", "4%"]);
  const spineShade = useTransform(rotateY, [0, 40, 140, 180], [0.5, 0.18, 0.22, 0.5]);
  const ink = onColor(book.color);
  return (
    <div className="book3d size-full [perspective:1900px]">
      <motion.div className="relative size-full [transform-style:preserve-3d]" style={{ rotateX, rotateY }}>
        {/* Front */}
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:translateZ(calc(var(--bt)/2))]">
          <CoverFace cover={book} priority={priority} />
          <div className="book-corners pointer-events-none absolute inset-0 overflow-hidden">
            <motion.div className="absolute inset-y-0 left-0 w-[220%] bg-[linear-gradient(105deg,transparent_30%,rgb(255_255_255/0.2)_42%,transparent_55%)] mix-blend-soft-light" style={{ x: sheenX }} />
          </div>
        </div>

        {/* Back */}
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)_translateZ(calc(var(--bt)/2))]">
          <div className="book-corners-back absolute inset-0 overflow-hidden bg-[#f7f3ea] [container-type:inline-size]">
            {book.backUrl ? (
              <Image src={book.backUrl} alt="" fill sizes={COVER_SIZES} className="object-cover" />
            ) : (
              <GeneratedBack book={book} />
            )}
            <div className="pointer-events-none absolute inset-y-0 right-0 w-[5%] bg-[linear-gradient(270deg,rgb(0_0_0/0.18),transparent)]" />
          </div>
        </div>

        {/* Spine (left face) */}
        <div
          className="absolute top-0 h-full overflow-hidden [backface-visibility:hidden]"
          style={{ width: "var(--bt)", left: "calc((var(--bw) - var(--bt)) / 2)", transform: "rotateY(-90deg) translateZ(calc(var(--bw) / 2))", background: book.color, color: ink.text }}
        >
          {book.spineUrl ? (
            <Image src={book.spineUrl} alt="" fill sizes="60px" className="object-cover" />
          ) : (
            <div className="flex size-full flex-col items-center justify-between py-[calc(var(--bt)*0.8)]">
              <span className="font-display max-h-[78%] truncate font-bold tracking-[-0.01em] [writing-mode:vertical-rl]" style={{ fontSize: "calc(var(--bt) * 0.42)" }}>{book.title}</span>
              <span className="font-display font-extrabold tracking-[0.08em]" style={{ fontSize: "calc(var(--bt) * 0.26)" }}>JBD</span>
            </div>
          )}
          <motion.div className="absolute inset-0 bg-black" style={{ opacity: spineShade }} />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(0_0_0/0.25),transparent_30%,rgb(255_255_255/0.12)_55%,rgb(0_0_0/0.3))]" />
        </div>

        {/* Page edges (right face) */}
        <div
          className="absolute top-[0.6%] h-[98.8%] bg-[repeating-linear-gradient(90deg,#f4efe3_0px,#f4efe3_1.5px,#d9d1bf_2.2px)] [backface-visibility:hidden]"
          style={{ width: "var(--bt)", left: "calc((var(--bw) - var(--bt)) / 2)", transform: "rotateY(90deg) translateZ(calc(var(--bw) / 2 - 1px))" }}
        >
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(0_0_0/0.14),transparent_40%,rgb(0_0_0/0.18))]" />
        </div>

        {/* Top and bottom edges */}
        <div
          className="absolute left-[1%] w-[98%] bg-[repeating-linear-gradient(0deg,#f4efe3_0px,#f4efe3_1.5px,#ddd5c4_2.2px)] [backface-visibility:hidden]"
          style={{ height: "var(--bt)", top: "calc((var(--bw) * 1.5 - var(--bt)) / 2)", transform: "rotateX(90deg) translateZ(calc(var(--bw) * 0.75 - 1px))" }}
        />
        <div
          className="absolute left-[1%] w-[98%] bg-[#cfc6b3] [backface-visibility:hidden]"
          style={{ height: "var(--bt)", top: "calc((var(--bw) * 1.5 - var(--bt)) / 2)", transform: "rotateX(-90deg) translateZ(calc(var(--bw) * 0.75 - 1px))" }}
        />
      </motion.div>
    </div>
  );
}

/** Back cover when none is uploaded: the description, set like a paperback's back. */
function GeneratedBack({ book }: { book: BookInfo }) {
  return (
    <div className="flex size-full flex-col px-[10%] pt-[11%] pb-[9%] text-[#2a2723]">
      <p className="font-display text-[5.4cqw] leading-[1.05] font-extrabold tracking-[-0.02em]" style={{ color: book.color }}>{book.title}</p>
      {book.subtitle && <p className="mt-[2.5cqw] text-[3.6cqw] leading-snug text-[#5e5a52]">{book.subtitle}</p>}
      <div className="mt-[4cqw] h-px w-[18%]" style={{ background: book.color }} />
      <p className="mt-[4cqw] line-clamp-[12] text-[3.5cqw] leading-[1.5] whitespace-pre-line">{book.description || "A course from the teaching ministry of Joshua B. David."}</p>
      <div className="mt-auto flex items-end justify-between gap-4 pt-[4cqw]">
        <p className="font-display text-[3.2cqw] leading-[1.05] font-extrabold uppercase">Joshua David<br />Academy</p>
        <p className="text-[3cqw] tracking-[0.18em] uppercase">Joshua B. David</p>
      </div>
    </div>
  );
}
