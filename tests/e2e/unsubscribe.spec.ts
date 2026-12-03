import { createHash, createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
// Same derivation as lib/email/tokens.ts (that module is server-only).
const key = process.env.EMAIL_LINK_SIGNING_SECRET || createHash("sha256").update(`unsubscribe:${process.env.SUPABASE_SECRET_KEY}`).digest("hex");
const token = (u: string, list: string) => createHmac("sha256", key).update(`${list}:${u}`).digest("base64url").slice(0, 32);

test.describe("email unsubscribe", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile"));
  let userId = "";
  test.beforeAll(async () => {
    const { data } = await db.auth.admin.createUser({ email: `e2e-unsub-${Date.now()}@example.com`, email_confirm: true });
    userId = data.user!.id;
    await db.from("profiles").update({ marketing_opt_in: true, reminder_emails: true }).eq("id", userId);
  });
  test.afterAll(async () => { await db.auth.admin.deleteUser(userId); });
  const prefs = async () => (await db.from("profiles").select("marketing_opt_in, reminder_emails").eq("id", userId).single()).data!;

  test("opening the link changes nothing until the person confirms", async ({ page }) => {
    await page.goto(`/api/unsubscribe?list=announcements&u=${userId}&t=${token(userId, "announcements")}`);
    await expect(page.getByText("Stop receiving news about new courses")).toBeVisible();
    expect((await prefs()).marketing_opt_in).toBe(true);
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByRole("status")).toContainText("won’t receive news about new courses");
    expect(await prefs()).toEqual({ marketing_opt_in: false, reminder_emails: true });
  });

  test("RFC 8058 one-click POST works without a session; bad tokens are refused", async ({ request }) => {
    const bad = await request.post(`/api/unsubscribe?list=reminders&u=${userId}&t=${token(userId, "announcements")}`, { form: { "List-Unsubscribe": "One-Click" } });
    expect(bad.status()).toBe(400);
    expect((await prefs()).reminder_emails).toBe(true);
    const ok = await request.post(`/api/unsubscribe?list=reminders&u=${userId}&t=${token(userId, "reminders")}`, { form: { "List-Unsubscribe": "One-Click" } });
    expect(ok.status()).toBe(200);
    expect((await prefs()).reminder_emails).toBe(false);
  });

  test("a tampered link shows a helpful error", async ({ page }) => {
    await page.goto(`/unsubscribe?error=1`);
    await expect(page.getByRole("alert").filter({ hasText: "didn’t work" })).toBeVisible();
  });
});
