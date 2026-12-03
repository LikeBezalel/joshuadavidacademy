import { test as setup } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "./helpers";

/**
 * Signs each demo role in once per run and saves the session, so specs don't
 * request a new code each time (Supabase allows one code per address per 60s).
 */
for (const [role, email] of [["student", "student@example.com"], ["admin", "admin@example.com"]] as const) {
  setup(`sign in ${role}`, async ({ page }) => {
    await signIn(page, email);
    await page.context().storageState({ path: `tests/e2e/.auth/${role}.json` });
  });
}

/**
 * Clears the demo student's questions so the database rate limit (5/hour)
 * doesn't trip on repeated runs. Local stack only.
 */
setup("reset demo student questions", async () => {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* env may come from the shell */
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SECRET_KEY;
  setup.skip(!key || !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(url), "local stack only");
  const db = createClient(url, key!, { auth: { persistSession: false } });
  const { data: p } = await db.from("profiles").select("id").eq("email", "student@example.com").single();
  const { data: qs } = await db.from("questions").select("id").eq("user_id", p!.id);
  const ids = (qs ?? []).map((q) => q.id);
  if (ids.length) {
    await db.from("answers").delete().in("question_id", ids);
    await db.from("email_outbox").delete().like("dedupe_key", "question:%");
    await db.from("questions").delete().in("id", ids);
  }
  // Accounts created by the "grant access by email" test.
  const { data: temp } = await db.from("profiles").select("id").like("email", "e2e-grant-%@example.com");
  for (const t of temp ?? []) {
    await db.from("enrollments").delete().eq("user_id", t.id);
    await db.auth.admin.deleteUser(t.id);
  }
});
