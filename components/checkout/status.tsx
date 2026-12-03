"use client";

import { useEffect, useState } from "react";
import { checkoutStatus, type CheckoutState } from "@/app/checkout/actions";
import { ButtonLink } from "@/components/ui/button";

const LIMIT_MS = 60_000;

/** Polls (every 2 s, up to 60 s) for the enrollment the webhook creates. */
export function CheckoutStatus({ sessionId }: { sessionId: string | null }) {
  const [s, setS] = useState<CheckoutState | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let alive = true;
    const started = Date.now();
    async function tick() {
      const r = await checkoutStatus(sessionId).catch(() => null);
      if (!alive) return;
      if (r) setS(r);
      if (r?.state === "ready" || r?.state === "unknown") return;
      if (Date.now() - started > LIMIT_MS) return setSlow(true);
      setTimeout(tick, 2000);
    }
    void tick();
    return () => { alive = false; };
  }, [sessionId]);

  if (s?.state === "ready") {
    return (
      <div role="status">
        <p className="eyebrow text-gold-deep">You&rsquo;re enrolled</p>
        <h1 className="mt-3 text-[clamp(2.4rem,7vw,4rem)] leading-tight font-extrabold">Welcome to {s.title}</h1>
        <p className="mt-4 text-[1.15rem] text-muted">Your receipt is on its way to your inbox. The course is in your library now.</p>
        <ButtonLink href={`/learn/${s.slug}`} size="lg" className="mt-8">Start the course</ButtonLink>
      </div>
    );
  }
  if (s?.state === "unknown") {
    return (
      <div role="status">
        <h1 className="text-[clamp(2.2rem,6vw,3.4rem)] font-extrabold">Thank you</h1>
        <p className="mt-4 text-[1.15rem] text-muted">If you completed a purchase, the course will appear in your library shortly and we&rsquo;ll email you.</p>
        <ButtonLink href="/library" size="lg" className="mt-8">Go to my library</ButtonLink>
      </div>
    );
  }
  return (
    <div role="status" aria-live="polite">
      <div className="mx-auto mb-8 size-14 animate-spin rounded-full border-4 border-line border-t-ink motion-reduce:animate-none" aria-hidden="true" />
      <h1 className="text-[clamp(2.2rem,6vw,3.4rem)] font-extrabold">Payment received</h1>
      {slow ? (
        <p className="mt-4 text-[1.15rem] text-muted">Your course is on its way. It&rsquo;s taking a little longer than usual. It will appear in your library within a few minutes, and we&rsquo;ll email your receipt as soon as it&rsquo;s ready.</p>
      ) : (
        <p className="mt-4 text-[1.15rem] text-muted">Setting up {s?.state === "pending" && s.title ? <strong>{s.title}</strong> : "your course"}&hellip;</p>
      )}
      {slow && <ButtonLink href="/library" variant="secondary" size="lg" className="mt-8">Go to my library</ButtonLink>}
    </div>
  );
}
