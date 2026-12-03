"use client";

import { useState } from "react";

/** The conference promo code, large and copyable (it's typed in at Stripe Checkout). */
export function PromoCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="rounded-2xl border-2 border-dashed border-gold bg-paper px-5 py-3 font-display text-[clamp(1.5rem,5vw,2.2rem)] font-extrabold tracking-[0.08em] break-all">{code}</span>
      <button
        type="button"
        className="min-h-12 rounded-full bg-gold px-6 font-display font-semibold text-ink hover:bg-paper"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {
            /* clipboard blocked (some in-app browsers): the code is on screen to type */
          }
        }}
      >
        {copied ? "Copied" : "Copy code"}
      </button>
      <span role="status" className="sr-only">{copied ? "Code copied" : ""}</span>
    </div>
  );
}
