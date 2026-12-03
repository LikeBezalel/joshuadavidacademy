import type { ReactNode } from "react";

export function AdminHeader({ title, eyebrow, actions, children }: { title: string; eyebrow?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2 text-muted">{eyebrow}</div>}
        <h1 className="text-[clamp(2.2rem,5vw,3.6rem)] font-extrabold">{title}</h1>
        {children && <div className="mt-2 text-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

export function Panel({ title, children, actions, id }: { title?: string; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={title && id ? id : undefined} className="card min-w-0 p-5 sm:p-7">
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 id={id} className="text-[1.5rem] font-extrabold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export const field =
  "mt-1.5 block w-full min-h-12 rounded-2xl border border-line bg-paper px-4 text-[1.05rem] text-ink focus:border-ink focus:outline-none disabled:opacity-60";

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="font-bold">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-[0.95rem] text-muted">{hint}</p>}
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "ok" | "warn" | "muted" | "bad" | "gold"; children: ReactNode }) {
  const tones = { ok: "bg-success/12 text-success", warn: "bg-amber/20 text-[#7a4f12]", muted: "bg-black/6 text-muted", bad: "bg-danger/10 text-danger", gold: "bg-gold/20 text-gold-deep" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.85rem] font-bold whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}
