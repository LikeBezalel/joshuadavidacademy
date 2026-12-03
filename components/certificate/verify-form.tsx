import { buttonClass } from "@/components/ui/button";

export function VerifyForm({ defaultValue = "", children }: { defaultValue?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-6 pt-10 pb-24 sm:px-10 sm:pt-16">
      <p className="eyebrow text-gold-deep">Certificates</p>
      <h1 className="mt-2 text-[clamp(2.2rem,6vw,3.4rem)] leading-[1.05] font-extrabold">Verify a certificate</h1>
      <p className="mt-4 text-[1.15rem] text-ink-soft">Every Joshua David Academy certificate has a number like <span className="font-bold whitespace-nowrap">JDA-7K3M-Q9TX</span>. Enter it to confirm who earned it, for which course, and when.</p>
      <form action="/verify" className="mt-8 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="number">Certificate number</label>
        <input id="number" name="number" defaultValue={defaultValue} required placeholder="JDA-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          className="min-h-14 flex-1 rounded-full border border-line bg-card px-6 text-[1.15rem] tracking-wide uppercase" />
        <button className={buttonClass("primary", "lg")}>Verify</button>
      </form>
      {children}
    </div>
  );
}
