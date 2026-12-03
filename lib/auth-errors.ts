/**
 * Maps Supabase Auth errors to plain, safe messages. No tokens, raw responses
 * or account-existence hints ever reach the UI. Pure and unit-tested.
 */
export type AuthErrorLike = { message?: string; status?: number; code?: string } | null;

export function mapAuthError(e: AuthErrorLike, step: "send" | "verify"): string {
  if (!e) return step === "send" ? "We couldn't send a code. Please try again." : "That code didn't work. Please try again.";
  const code = e.code ?? "";
  const msg = e.message ?? "";
  const status = e.status ?? -1;
  if (status === 0 || /fetch|network/i.test(msg)) {
    return "We couldn't reach the sign-in service. Check your connection and try again.";
  }
  if (status === 429 || code.includes("rate_limit") || /rate limit|too many/i.test(msg)) {
    const wait = /(\d+)\s*seconds?/i.exec(msg)?.[1];
    return wait
      ? `Too many attempts. Please wait ${wait} seconds and try again.`
      : "Too many attempts right now. Please wait a minute and try again.";
  }
  if (step === "verify" && (code === "otp_expired" || /expired|invalid/i.test(msg))) {
    return "That code has expired or isn't right. Check the newest email, or send a new code.";
  }
  if (code === "email_address_invalid" || /invalid.*email/i.test(msg)) {
    return "That email address doesn't look right.";
  }
  return step === "send" ? "We couldn't send a code. Please try again." : "That code didn't work. Please try again.";
}

export function validateEmail(email: string): string | null {
  const v = email.trim();
  if (!v) return "Enter your email address.";
  if (v.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return "That email address doesn't look right.";
  return null;
}
