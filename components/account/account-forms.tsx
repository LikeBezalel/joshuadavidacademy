"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { updateName, updatePreferences } from "@/app/(student)/account/actions";
import { Button } from "@/components/ui/button";
import { getBrowserClient } from "@/lib/supabase/browser";

const input = "min-h-13 w-full rounded-2xl border border-line bg-paper px-4 text-[1.1rem] focus:border-ink focus:outline-none";

function Note({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <p role={msg.ok ? "status" : "alert"} className={`font-bold ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>;
}

export function NameForm({ initial }: { initial: string }) {
  const [name, setName] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateName(name);
          setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
        });
      }}
    >
      <label htmlFor="acct-name" className="font-bold">Your name</label>
      <p id="acct-name-hint" className="-mt-2 text-muted">Used in emails and printed on new certificates.</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input id="acct-name" aria-describedby="acct-name-hint" className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" />
        <Button type="submit" className="shrink-0" disabled={pending || name.trim() === initial.trim()}>Save</Button>
      </div>
      <Note msg={msg} />
    </form>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-5 py-4">
      <div>
        <label htmlFor={id} className="font-bold">{label}</label>
        <p id={`${id}-h`} className="text-muted">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={`${id}-h`}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? "bg-ink" : "bg-black/15"}`}
      >
        <span className={`absolute top-1 left-1 size-6 rounded-full bg-paper shadow transition-transform motion-reduce:transition-none ${checked ? "translate-x-6" : ""}`} />
      </button>
    </div>
  );
}

export function EmailPreferences({ marketing, reminders }: { marketing: boolean; reminders: boolean }) {
  const [state, setState] = useState({ marketing_opt_in: marketing, reminder_emails: reminders });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async (patch: Partial<typeof state>) => {
    const prev = state;
    setState({ ...state, ...patch });
    const r = await updatePreferences(patch);
    if (!r.ok) {
      setState(prev);
      setMsg({ ok: false, text: r.error });
    } else setMsg({ ok: true, text: "Saved." });
  };
  return (
    <div>
      <div className="divide-y divide-line">
        <Toggle label="Study reminders" hint="A gentle nudge when you haven't continued a course in a while." checked={state.reminder_emails} onChange={(v) => save({ reminder_emails: v })} />
        <Toggle label="News about new courses" hint="Occasional announcements from the ministry." checked={state.marketing_opt_in} onChange={(v) => save({ marketing_opt_in: v })} />
      </div>
      <p className="mt-2 text-muted">Receipts, sign-in codes and answers to your questions are always sent.</p>
      <div className="mt-2"><Note msg={msg} /></div>
    </div>
  );
}

const authError = (m: string | undefined) => {
  const s = (m ?? "").toLowerCase();
  if (s.includes("already") && (s.includes("registered") || s.includes("exists"))) return "That email address is already used by another account.";
  if (s.includes("rate") || s.includes("seconds") || s.includes("security purposes")) return "Please wait a minute before asking for new codes.";
  if (s.includes("expired") || s.includes("invalid")) return "That code didn't work or has expired. Check it, or ask for new codes.";
  if (s.includes("email") && s.includes("invalid")) return "Please enter a valid email address.";
  return "Something went wrong. Please try again.";
};

/**
 * Q9: changing the sign-in email needs a code from the CURRENT address and a
 * code from the NEW address (Supabase Secure Email Change; enforced by Auth,
 * which only completes the change after both). Runs in the browser so
 * Supabase's per-IP limits see the student's own address.
 */
export function EmailChange({ current }: { current: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "codes" | "done">("idle");
  const [next, setNext] = useState("");
  const [codes, setCodes] = useState({ current: "", next: "" });
  const [verified, setVerified] = useState({ current: false, next: false });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const supabase = getBrowserClient();

  const request = () =>
    start(async () => {
      setMsg(null);
      const email = next.trim().toLowerCase();
      if (email === current.toLowerCase()) return setMsg({ ok: false, text: "That's already your email address." });
      const { error } = await supabase.auth.updateUser({ email });
      if (error) return setMsg({ ok: false, text: authError(error.message) });
      setNext(email);
      setVerified({ current: false, next: false });
      setCodes({ current: "", next: "" });
      setStep("codes");
      setMsg({ ok: true, text: `We sent a code to ${current} and another to ${email}.` });
    });

  const verify = (which: "current" | "next") =>
    start(async () => {
      setMsg(null);
      const email = which === "current" ? current : next;
      const { data, error } = await supabase.auth.verifyOtp({ email, token: codes[which].trim(), type: "email_change" });
      if (error) return setMsg({ ok: false, text: authError(error.message) });
      const both = { ...verified, [which]: true };
      setVerified(both);
      if (data.session || (both.current && both.next)) {
        setStep("done");
        setMsg({ ok: true, text: `Your email is now ${next}. Use it the next time you sign in.` });
        router.refresh();
      } else {
        setMsg({ ok: true, text: `Confirmed. Now enter the code sent to ${which === "current" ? next : current}.` });
      }
    });

  if (step === "idle" || step === "done") {
    return (
      <div className="grid gap-3">
        <p className="font-bold">Email address</p>
        <p className="-mt-2 text-ink-soft">{step === "done" ? next : current}</p>
        {step === "done" && <Note msg={msg} />}
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); request(); }}>
          <label htmlFor="acct-new-email" className="font-bold">Change to</label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input id="acct-new-email" type="email" required className={input} value={step === "done" ? "" : next} onChange={(e) => { setStep("idle"); setNext(e.target.value); }} autoComplete="email" placeholder="new@example.com" />
            <Button type="submit" className="shrink-0" disabled={pending || !next.trim()}>Send codes</Button>
          </div>
          <p className="text-muted">To keep your account safe, we&rsquo;ll send a code to your current address and to the new one. Both are needed.</p>
          {step === "idle" && <Note msg={msg} />}
        </form>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <p className="text-ink-soft">Changing your email from <span className="font-bold">{current}</span> to <span className="font-bold">{next}</span>. Codes expire after 10 minutes.</p>
      <Note msg={msg} />
      {(["current", "next"] as const).map((which) => (
        <CodeField
          key={which}
          id={`code-${which}`}
          label={`Code sent to ${which === "current" ? current : next}`}
          value={codes[which]}
          verified={verified[which]}
          pending={pending}
          onChange={(v) => setCodes((c) => ({ ...c, [which]: v }))}
          onSubmit={() => verify(which)}
        />
      ))}
      <div className="flex flex-wrap gap-3">
        <Button variant="ghost" type="button" disabled={pending} onClick={request}>Send new codes</Button>
        <Button variant="ghost" type="button" onClick={() => { setStep("idle"); setMsg(null); }}>Cancel</Button>
      </div>
    </div>
  );
}

function CodeField({ id, label, value, verified, pending, onChange, onSubmit }: { id: string; label: string; value: string; verified: boolean; pending: boolean; onChange: (v: string) => void; onSubmit: () => void }) {
  if (verified) return <p className="font-bold text-success">✓ {label.replace("Code sent to", "Confirmed:")}</p>;
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <label htmlFor={id} className="font-bold">{label}</label>
      <div className="flex gap-3">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          className={`${input} max-w-44 text-center text-[1.4rem] tracking-[0.3em]`}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        />
        <Button type="submit" disabled={pending || value.length !== 6}>Confirm</Button>
      </div>
    </form>
  );
}
