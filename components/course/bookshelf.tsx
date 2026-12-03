"use client";

import { motion, useReducedMotion } from "motion/react";
import { Book, type BookData } from "./book";

/**
 * Dark "Your library" shelf: books stand in a row with alternating tilts, the
 * middle one slightly forward (desktop mockup). Scrolls horizontally on small
 * screens with snap points.
 */
export function ShelfRow({ books }: { books: BookData[] }) {
  const reduce = useReducedMotion();
  const poses = ["tilt-left", "stand", "tilt-right"] as const;
  return (
    <div className="-mx-6 overflow-x-auto px-6 pb-10 [scrollbar-width:none] sm:-mx-10 sm:px-10">
      <ul className="flex min-w-max items-end gap-8 pt-8 sm:gap-12" role="list">
        {books.map((b, i) => (
          <motion.li
            key={b.slug}
            initial={reduce ? false : { opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.7, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="snap-center"
          >
            <Book book={b} pose={poses[i % 3]} size={i % 3 === 1 ? "lg" : "md"} />
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Phone library: books lie as tilted slabs stacked down the page (mockup +
 * reference). Each slab lifts toward the reader as it scrolls into view.
 */
export function SlabStack({ books }: { books: BookData[] }) {
  const reduce = useReducedMotion();
  return (
    <ul className="mx-auto flex max-w-sm flex-col items-center [perspective:1600px]" role="list">
      {books.map((b, i) => (
        <motion.li
          key={b.slug}
          className="relative -mb-6 w-full first:mt-4 last:mb-0"
          style={{ zIndex: books.length - i }}
          initial={reduce ? false : { opacity: 0, rotateX: 25, y: 50 }}
          whileInView={{ opacity: 1, rotateX: 0, y: 0 }}
          viewport={{ once: true, margin: "-30px" }}
          transition={{ duration: 0.75, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mx-auto w-[76%] max-w-[19rem] -translate-x-[3%]">
            <Book book={b} pose="slab" size="fluid" titleSize="lg" />
          </div>
        </motion.li>
      ))}
    </ul>
  );
}
