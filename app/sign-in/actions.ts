"use server";

import { adminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth";

/**
 * Runs once right after a successful code sign-in. If this email is listed in
 * ADMIN_BOOTSTRAP_EMAILS and NO admin exists yet, makes it the first admin
 * (DB function, advisory-locked, audited). A no-op afterwards, so the env var
 * can never override the admin list kept in the database (Decision 7).
 */
export async function afterSignIn(): Promise<{ ok: true }> {
  const user = await getSessionUser();
  if (!user) return { ok: true };
  const bootstrap = (process.env.ADMIN_BOOTSTRAP_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (bootstrap.includes(user.email.toLowerCase())) {
    await adminClient().rpc("bootstrap_first_admin", { p_user: user.id });
  }
  await adminClient().from("profiles").update({ last_active_at: new Date().toISOString() }).eq("id", user.id);
  return { ok: true };
}
