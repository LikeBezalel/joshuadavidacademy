import type { ReactNode } from "react";
import { LEGAL } from "@/lib/legal";

/** Shared layout for the legal pages: readable measure, generous type. */
export function LegalPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-6 pt-8 pb-10 sm:px-10">
      <p className="eyebrow text-gold-deep">Joshua David Academy</p>
      <h1 className="mt-3 text-[clamp(2.6rem,7vw,4.4rem)] font-extrabold tracking-[-0.045em]">{title}</h1>
      <p className="mt-3 text-muted">Last updated {LEGAL.updated}</p>
      {!LEGAL.reviewed && (
        <p className="mt-6 rounded-2xl bg-amber/15 px-5 py-4 text-[1rem]">
          <strong>Draft.</strong> This page is being finalised by the ministry and may change before the academy opens.
        </p>
      )}
      {intro && <div className="mt-8 text-[1.2rem] leading-relaxed text-ink-soft">{intro}</div>}
      <div className="legal mt-8 text-[1.08rem] leading-[1.75] text-ink-soft [&_a]:font-bold [&_a]:text-ink [&_a]:underline [&_h2]:mt-12 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-[1.6rem] [&_h2]:font-extrabold [&_h2]:text-ink [&_li]:mt-2 [&_p]:mt-4 [&_strong]:text-ink [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}

/** "email us at …", or a pointer to /support while no support address is set. */
export function ContactLine({ email }: { email: string | null }) {
  return email ? <a href={`mailto:${email}`}>{email}</a> : <a href="/support">our support page</a>;
}
