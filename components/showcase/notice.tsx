"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

/** A checkout message floating over the stage, dismissible. */
export function StageNotice({ tone, text }: { tone: "info" | "warn"; text: string }) {
  const [open, setOpen] = useState(true);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role={tone === "warn" ? "alert" : "status"}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className={`fixed inset-x-4 top-4 z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl p-4 font-bold text-ink shadow-[0_20px_50px_-20px_rgb(0_0_0/0.5)] ${tone === "warn" ? "bg-[#fbe9c8]" : "bg-paper"}`}
        >
          <p className="flex-1">{text}</p>
          <button type="button" onClick={() => setOpen(false)} className="-m-1 grid size-9 shrink-0 place-items-center rounded-full hover:bg-black/5" aria-label="Dismiss">
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
