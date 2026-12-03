"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveSettings, type SettingsInput } from "@/app/admin/settings/actions";
import { Field, field } from "@/components/admin/ui";
import { useResult } from "@/components/admin/use-result";
import { Button } from "@/components/ui/button";

export function SettingsForm({ initial }: { initial: SettingsInput }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSettings(s);
          setMsg(r.ok ? { ok: true, text: r.data?.warning ? `Saved. ${r.data.warning}` : "Settings saved." } : { ok: false, text: r.error });
          if (r.ok) router.refresh();
        });
      }}
    >
      <Field label="Support email" htmlFor="st-support" hint="Shown to students for help with payments, access and account deletion, and in receipts.">
        <input id="st-support" type="email" className={field} value={s.support_email} onChange={(e) => setS({ ...s, support_email: e.target.value })} placeholder="help@joshuadavidacademy.com" />
      </Field>
      <Field label="Conference promotion code" htmlFor="st-promo" hint="Shown on the conference page. Create the code in Stripe first; we check it exists and is active.">
        <input id="st-promo" className={`${field} uppercase`} value={s.conference_promo_code} maxLength={40} onChange={(e) => setS({ ...s, conference_promo_code: e.target.value.trim() })} autoComplete="off" spellCheck={false} />
      </Field>
      <div className="flex items-start justify-between gap-5">
        <div>
          <label htmlFor="st-quizzes" className="font-bold">Quizzes</label>
          <p id="st-quizzes-h" className="text-[0.95rem] text-muted">Off by default. When on, lessons that have a quiz show it to students. Quizzes never block completion.</p>
        </div>
        <button id="st-quizzes" type="button" role="switch" aria-checked={s.quizzes_enabled} aria-describedby="st-quizzes-h" onClick={() => setS({ ...s, quizzes_enabled: !s.quizzes_enabled })}
          className={`relative mt-1 h-8 w-14 shrink-0 rounded-full transition-colors ${s.quizzes_enabled ? "bg-ink" : "bg-black/15"}`}>
          <span className={`absolute top-1 left-1 size-6 rounded-full bg-paper shadow transition-transform motion-reduce:transition-none ${s.quizzes_enabled ? "translate-x-6" : ""}`} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>Save settings</Button>
        {msg}
      </div>
    </form>
  );
}
