import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { latestCode } from "./helpers";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

for (const [path, heading] of [["/support", "Help & support"], ["/terms", "Terms"], ["/privacy", "Privacy"], ["/refunds", "Refund policy"], ["/conference", "Keep the fire burning."]] as const) {
  test(`${path} renders for signed-out visitors and fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test.describe("settings-driven content", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "data setup runs once"));

  test("support and conference pages show the admin's support email and promo code", async ({ page }) => {
    const { data: before } = await db.from("app_settings").select("key, value").in("key", ["support_email", "conference_promo_code"]);
    try {
      await db.from("app_settings").update({ value: "help@example.org" }).eq("key", "support_email");
      await db.from("app_settings").update({ value: "CONF2026" }).eq("key", "conference_promo_code");
      await page.goto("/support");
      await expect(page.getByRole("link", { name: "help@example.org" })).toHaveAttribute("href", "mailto:help@example.org");
      await page.goto("/privacy");
      await expect(page.getByRole("link", { name: "help@example.org" }).first()).toBeVisible();
      await page.goto("/conference");
      await expect(page.getByRole("heading", { name: "Conference offer" })).toBeVisible();
      await expect(page.getByText("CONF2026", { exact: true })).toBeVisible();
    } finally {
      for (const r of before ?? []) await db.from("app_settings").update({ value: r.value }).eq("key", r.key);
    }
  });

  test("a conference guest signs up free and lands on the free lesson; the profile records the source", async ({ page }) => {
    const email = `conf-${Date.now()}@example.com`;
    await page.goto("/conference");
    const watch = page.getByRole("link", { name: "Watch a free lesson" });
    await expect(watch).toHaveAttribute("href", /^\/sign-in\?source=conference&next=%2Flearn%2F/);
    await watch.click();
    await expect(page.getByRole("heading", { name: "Watch free" })).toBeVisible();
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("6-digit code").fill(await latestCode(email, since));
    await page.waitForURL(/\/learn\/[a-z0-9-]+\/[0-9a-f-]{36}$/);
    const { data: p } = await db.from("profiles").select("id, signup_source").eq("email", email).single();
    expect(p!.signup_source).toBe("conference");
    await db.auth.admin.deleteUser(p!.id);
  });

  test("an unknown source value is ignored", async ({ page }) => {
    await page.goto("/sign-in?source=evil");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  });
});
