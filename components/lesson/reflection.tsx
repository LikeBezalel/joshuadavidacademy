"use client";

import { useState, useTransition } from "react";
import { saveReflection } from "@/app/(student)/learn/actions";

/** One reflection prompt with a private answer. Saves on blur and with the button. */
export function Reflection({ id, prompt, initial, index }: { id: string; prompt: string; initial: string; index: number }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    if (value.trim() === saved.trim()) return;
    setStatus("saving");
    start(async () => {
      const res = await saveReflection({ questionId: id, response: value });
      if (res.ok) {
        setSaved(value);
        setStatus("saved");
        setError(null);
      } else {
        setStatus("error");
        setError(res.error);
      }
    });
  }

  const fieldId = `reflection-${id}`;
  return (
    <div className="card p-5 sm:p-6">
      <label htmlFor={fieldId} className="block text-[1.15rem] font-bold">
        <span className="font-display mr-2 text-gold-deep">{index}.</span>{prompt}
      </label>
      <textarea id={fieldId} value={value} onChange={(e) => { setValue(e.target.value); setStatus("idle"); }} onBlur={save} rows={4} maxLength={10000}
        className="mt-3 block w-full resize-y rounded-2xl border border-line bg-paper px-4 py-3 text-[1.05rem] leading-relaxed focus:border-ink focus:outline-none"
        placeholder="Write your thoughts. Only you can see this." aria-describedby={`${fieldId}-status`} />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p id={`${fieldId}-status`} aria-live="polite" className={`text-[0.95rem] ${status === "error" ? "text-danger" : "text-muted"}`}>
          {status === "saving" || pending ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? error : "Private to you"}
        </p>
        <button type="button" onClick={save} disabled={pending || value.trim() === saved.trim()}
          className="min-h-11 rounded-full px-4 font-bold underline-offset-4 hover:underline disabled:opacity-40">Save</button>
      </div>
    </div>
  );
}
