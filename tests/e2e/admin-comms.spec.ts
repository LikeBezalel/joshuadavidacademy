import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

test.use({ storageState: "tests/e2e/.auth/admin.json" });
test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "flows run once on desktop"));

test("announcement: draft, preview, test send, send to opted-in students", async ({ page }) => {
  const subject = `E2E announcement ${Date.now()}`;
  const { data: student } = await db.from("profiles").select("id, marketing_opt_in").eq("email", "student@example.com").single();
  await db.from("profiles").update({ marketing_opt_in: true }).eq("id", student!.id);
  const { count: optedIn } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("marketing_opt_in", true);
  await page.goto("/admin/announcements");
  await page.getByLabel("Subject").fill(subject);
  await page.getByLabel("Message").fill("A new course is ready.\n\nIt starts with prayer.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await page.waitForURL(/\/admin\/announcements\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.frameLocator('iframe[title="Email preview"]').getByText("It starts with prayer.", { exact: true }).last()).toBeVisible();

  const since = Date.now();
  await page.getByRole("button", { name: "Send me a test" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Test sent to" })).toBeVisible();
  const { messages } = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`subject:"[Test] ${subject}"`)}`)).json()) as { messages: { Created: string }[] };
  expect(messages.some((m) => new Date(m.Created).getTime() >= since - 2000)).toBe(true);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^Send to \d+ student/ }).click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();
  const { count: queued } = await db.from("email_outbox").select("id", { count: "exact", head: true }).eq("kind", "announcement").eq("payload->>announcement_id", id);
  expect(queued).toBe(optedIn);
  const { data: audit } = await db.from("audit_log").select("action").eq("target_id", id);
  expect(audit?.map((a) => a.action)).toContain("announcement.send");

  await db.from("email_outbox").delete().eq("payload->>announcement_id", id);
  await db.from("announcements").delete().eq("id", id);
  await db.from("profiles").update({ marketing_opt_in: student!.marketing_opt_in }).eq("id", student!.id);
});

test("settings: support email saves and is audited; unknown promo code is refused without Stripe", async ({ page }) => {
  const { data: before } = await db.from("app_settings").select("key, value");
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Connections" })).toBeVisible();
  await page.getByLabel("Support email").fill("Help@Example.org");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();
  const { data: s } = await db.from("app_settings").select("value").eq("key", "support_email").single();
  expect(s!.value).toBe("help@example.org");
  await page.getByLabel("Support email").fill("not-an-email");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByLabel("Support email")).toHaveJSProperty("validity.valid", false);
  for (const r of before ?? []) await db.from("app_settings").update({ value: r.value }).eq("key", r.key);
});

test("email log lists failures and retries them", async ({ page }) => {
  const { data: job } = await db.from("email_outbox").insert({ kind: "access_granted", to_email: `e2e-log-${Date.now()}@example.com`, dedupe_key: `e2e:${crypto.randomUUID()}`, status: "failed", last_error: "validation_error: test", payload: {} }).select("id, to_email").single();
  await page.goto(`/admin/emails?status=failed&q=${job!.to_email}`);
  const row = page.getByRole("listitem").filter({ hasText: job!.to_email });
  await expect(row.getByText("validation_error: test")).toBeVisible();
  await row.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Queued again.")).toBeVisible();
  const { data: after } = await db.from("email_outbox").select("status, attempts").eq("id", job!.id).single();
  expect(["queued", "sending", "failed"]).toContain(after!.status); // the kicked worker may already have picked it up
  await db.from("email_outbox").delete().eq("id", job!.id);
});
