"use client";

import { useState } from "react";

/** A small success/error line for admin forms (announced politely / assertively). */
export function useResult() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const node = msg && (
    <p role={msg.ok ? "status" : "alert"} className={`text-[0.95rem] font-bold ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>
  );
  return [setMsg, node] as const;
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-[0.95rem] font-bold"><span>{label}</span><span className="tabular">{pct}%</span></div>
      <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-black/8">
        <div className="h-full rounded-full bg-ink transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
