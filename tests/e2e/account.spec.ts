import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

async function codeFor(email: string, subject: RegExp, since: number) {
  for (let i = 0; i < 40; i += 1) {
    const r = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()) as { messages: { ID: string; Subject: string; Created: string }[] };
    const m = r.messages.find((x) => subject.test(x.Subject) && new Date(x.Created).getTime() >= since - 2000);
    if (m) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { Text: string };
      const c = msg.Text.match(/\b(\d{6})\b/)?.[1];
      if (c) return c;
    }
    await new Promise((res) => setTimeout(res, 400));
  }
  throw new Error(`no code for ${email}`);
}

test.describe("account", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "flow runs once on desktop"));
  const t = Date.now();
  const oldEmail = `e2e-acct-${t}@example.com`;
  const newEmail = `e2e-acct-new-${t}@example.com`;
  let userId = "";
  test.beforeAll(async () => {
    const { data } = await db.auth.admin.createUser({ email: oldEmail, email_confirm: true });
    userId = data.user!.id;
  });
  test.afterAll(async () => { await db.auth.admin.deleteUser(userId); });
  const profile = async () => (await db.from("profiles").select("email, full_name, marketing_opt_in, reminder_emails").eq("id", userId).single()).data!;

  test("name, preferences, two-code email change, sign out", async ({ page }) => {
    await signIn(page, oldEmail, "/account");
    await expect(page.getByRole("heading", { name: "Your account", level: 1 })).toBeVisible();

    await page.getByLabel("Your name").fill("Lydia of Thyatira");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    expect((await profile()).full_name).toBe("Lydia of Thyatira");

    const before = await profile();
    await page.getByRole("switch", { name: "News about new courses" }).click();
    await expect(page.getByRole("switch", { name: "News about new courses" })).toHaveAttribute("aria-checked", String(!before.marketing_opt_in));
    await expect.poll(async () => (await profile()).marketing_opt_in).toBe(!before.marketing_opt_in);

    // Email change needs BOTH codes (Q9)
    const since = Date.now();
    await page.getByLabel("Change to").fill(newEmail);
    await page.getByRole("button", { name: "Send codes" }).click();
    await expect(page.getByText(`We sent a code to ${oldEmail} and another to ${newEmail}.`)).toBeVisible();
    const oldCode = await codeFor(oldEmail, /email/i, since);
    const newCode = await codeFor(newEmail, /email/i, since);

    await page.getByLabel(`Code sent to ${newEmail}`).fill(newCode);
    await page.getByLabel(`Code sent to ${newEmail}`).press("Enter");
    await expect(page.getByText(`Now enter the code sent to ${oldEmail}`)).toBeVisible();
    expect((await profile()).email).toBe(oldEmail); // one code is not enough

    await page.getByLabel(`Code sent to ${oldEmail}`).fill(oldCode);
    await page.getByLabel(`Code sent to ${oldEmail}`).press("Enter");
    await expect(page.getByText(`Your email is now ${newEmail}`)).toBeVisible();
    await expect.poll(async () => (await profile()).email).toBe(newEmail);

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.goto("/account");
    await page.waitForURL((u) => u.pathname === "/sign-in");
  });
});

test("account page has no sideways scroll", async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...(info.project.use as object), storageState: "tests/e2e/.auth/student.json" });
  const page = await ctx.newPage();
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Your account", level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
});
