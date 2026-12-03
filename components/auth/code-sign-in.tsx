"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { afterSignIn } from "@/app/sign-in/actions";
import { Button } from "@/components/ui/button";
import { mapAuthError, validateEmail } from "@/lib/auth-errors";
import { getBrowserClient } from "@/lib/supabase/browser";

const RESEND_COOLDOWN_S = 60;
const PENDING_KEY = "jda.pendingSignInEmail";

function readPending(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}
function writePending(email: string | null) {
  try {
    if (email) window.sessionStorage.setItem(PENDING_KEY, email);
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* private mode: the URL step still carries us through a reload */
  }
}

/**
 * Six-digit email code sign-in (Decision 1). One flow for new and returning
 * students. Calls Supabase from the browser so per-IP limits apply per person.
 * Survives a reload on the code screen (in-app browsers reload when the user
 * switches to their mail app): the pending email is kept in sessionStorage.
 */
export function CodeSignIn({ next, source }: { next: string; source?: "conference" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const pending = readPending();
    if (pending && new URLSearchParams(window.location.search).get("step") === "code") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring state after a reload
      setEmail(pending);
      setStage("code");
    }
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  useEffect(() => {
    (stage === "code" ? codeRef : emailRef).current?.focus();
  }, [stage]);

  function startCooldown() {
    setCooldown(RESEND_COOLDOWN_S);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1 && timer.current) clearInterval(timer.current);
        return Math.max(0, c - 1);
      });
    }, 1000);
  }

  function setStep(step: "email" | "code") {
    const url = new URL(window.location.href);
    if (step === "code") url.searchParams.set("step", "code");
    else url.searchParams.delete("step");
    window.history.replaceState(null, "", url.pathname + url.search);
    setStage(step);
  }

  async function sendCode(isResend = false) {
    if (busy || cooldown > 0) return;
    const invalid = validateEmail(email);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: err } = await getBrowserClient().auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        // `data` is stored as user metadata on sign-up only; the profile trigger copies signup_source.
        options: { shouldCreateUser: true, ...(source ? { data: { signup_source: source } } : {}) },
      });
      if (err) {
        setError(mapAuthError(err, "send"));
        return;
      }
      writePending(email.trim().toLowerCase());
      setStep("code");
      startCooldown();
      if (isResend) setNotice("We sent a new code. Use the newest email.");
    } catch {
      setError(mapAuthError({ status: 0 }, "send"));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(value = code) {
    const token = value.replace(/\D/g, "");
    if (busy || token.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await getBrowserClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" });
      if (err) {
        setError(mapAuthError(err, "verify"));
        setCode("");
        return;
      }
      writePending(null);
      await afterSignIn();
      router.replace(next);
      router.refresh();
    } catch {
      setError(mapAuthError({ status: 0 }, "verify"));
    } finally {
      setBusy(false);
    }
  }

  const field =
    "mt-2 block w-full min-h-14 rounded-2xl border border-line bg-card px-5 text-[1.15rem] text-ink shadow-[inset_0_1px_2px_rgb(0_0_0/0.04)] placeholder:text-faint focus:border-ink focus:outline-none";

  return (
    <div aria-live="polite">
      {stage === "email" ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
          className="space-y-5"
        >
          <div>
            <label htmlFor="email" className="text-[1.05rem] font-bold">Email address</label>
            <input ref={emailRef} id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
              value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="you@example.com"
              aria-invalid={!!error} aria-describedby={error ? "signin-error" : "email-help"} />
            <p id="email-help" className="mt-2 text-[1rem] text-muted">
              New here or coming back, it&apos;s the same: we&apos;ll email you a 6-digit code. No password needed.
            </p>
          </div>
          {error && <p id="signin-error" role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-[1rem] text-danger">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Email me a code"}
          </Button>
        </form>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void verifyCode();
          }}
          className="space-y-5"
        >
          <p className="text-[1.05rem] text-muted">
            We sent a 6-digit code to <strong className="text-ink">{email.trim()}</strong>. Type it below. You don&apos;t need to click anything in the email.
          </p>
          <div>
            <label htmlFor="code" className="text-[1.05rem] font-bold">6-digit code</label>
            <input ref={codeRef} id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6}
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(v);
                if (v.length === 6) void verifyCode(v);
              }}
              className={`${field} font-mono text-center text-[1.9rem] tracking-[0.45em]`}
              aria-invalid={!!error} aria-describedby={error ? "signin-error" : undefined} />
          </div>
          {notice && !error && <p className="rounded-2xl bg-success/10 px-4 py-3 text-[1rem] text-success">{notice}</p>}
          {error && <p id="signin-error" role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-[1rem] text-danger">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy || code.length !== 6}>
            {busy ? "Checking…" : "Sign in"}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-3 text-[1rem]">
            <button type="button" className="min-h-11 font-bold underline underline-offset-4"
              onClick={() => {
                writePending(null);
                setCode("");
                setError(null);
                setStep("email");
              }}>
              Use a different email
            </button>
            <button type="button" className="min-h-11 font-bold underline underline-offset-4 disabled:no-underline disabled:opacity-60"
              disabled={cooldown > 0 || busy} onClick={() => void sendCode(true)}>
              {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
            </button>
          </div>
          <p className="text-[0.95rem] text-muted">Can&apos;t find it? Check your spam or promotions folder. Codes expire after 10 minutes.</p>
        </form>
      )}
    </div>
  );
}
