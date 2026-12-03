import { test as setup } from "@playwright/test";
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
