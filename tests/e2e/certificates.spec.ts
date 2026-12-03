import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const SLUG = "the-heart-of-prayer";

test.describe("certificates", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "flow runs once on desktop; layout checked below"));
  const email = `e2e-cert-${Date.now()}@example.com`;
  let userId = "";
  let courseId = "";

  test.beforeAll(async () => {
    const { data: u } = await db.auth.admin.createUser({ email, email_confirm: true });
    userId = u.user!.id;
    const { data: admin } = await db.from("profiles").select("id").eq("role", "admin").limit(1).single();
    const { data: course } = await db.from("courses").select("id").eq("slug", SLUG).single();
    courseId = course!.id;
    const { error } = await db.rpc("grant_course_access", { p_actor: admin!.id, p_user: userId, p_course: courseId, p_source: "complimentary" });
    if (error) throw error;
    const { data: lessons } = await db.from("lessons").select("id").eq("course_id", courseId).eq("published", true);
    const now = new Date().toISOString();
    await db.from("lesson_progress").insert(lessons!.map((l) => ({ user_id: userId, lesson_id: l.id, completed_at: now, last_position_seconds: 0, max_position_seconds: 0 })));
  });
  test.afterAll(async () => {
    await db.from("certificates").delete().eq("user_id", userId);
    await db.from("email_outbox").delete().eq("user_id", userId);
    await db.from("lesson_progress").delete().eq("user_id", userId);
    await db.from("enrollments").delete().eq("user_id", userId);
    await db.auth.admin.deleteUser(userId);
  });

  test("receive, download, share and verify; admin corrects and revokes", async ({ page, browser }) => {
    await signIn(page, email, `/learn/${SLUG}/certificate`);
    await expect(page.getByRole("heading", { name: "Receive your certificate" })).toBeVisible();
    await page.getByLabel("Name on the certificate").fill("Grace Fielding");
    await page.getByRole("button", { name: "Receive your certificate" }).click();
    await expect(page.getByRole("heading", { name: "Your certificate" })).toBeFocused();
    await expect(page.getByText("Grace Fielding")).toBeVisible();

    const { data: cert } = await db.from("certificates").select("id, certificate_number").eq("user_id", userId).single();
    expect(cert!.certificate_number).toMatch(/^JDA-[2-9A-HJ-KMNP-TV-Z]{4}-[2-9A-HJ-KMNP-TV-Z]{4}$/);
    const { count: mails } = await db.from("email_outbox").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "course_completed");
    expect(mails).toBe(1);

    // PDF download (owner only)
    const pdf = await page.request.get(`/certificates/${cert!.id}/pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect(pdf.headers()["content-disposition"]).toContain(cert!.certificate_number);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    // Coming back goes straight to the certificate
    await page.goto(`/learn/${SLUG}/certificate`);
    await page.waitForURL(`**/certificates/${cert!.id}`);
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "certificate page scrolls sideways on a phone").toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Another student can't see it or download it
    const other = await browser.newContext({ storageState: "tests/e2e/.auth/student.json" });
    const op = await other.newPage();
    expect((await op.goto(`/certificates/${cert!.id}`))!.status()).toBe(404);
    expect((await op.request.get(`/certificates/${cert!.id}/pdf`)).status()).toBe(404);
    await other.close();

    // Public verification, typed loosely
    const anon = await browser.newContext();
    const ap = await anon.newPage();
    await ap.goto("/verify");
    await ap.getByLabel("Certificate number").fill(cert!.certificate_number.toLowerCase().replace(/-/g, " "));
    await ap.getByRole("button", { name: "Verify" }).click();
    await ap.waitForURL(`**/verify/${cert!.certificate_number}`);
    await expect(ap.getByRole("status")).toContainText("Valid certificate");
    await expect(ap.getByRole("status")).toContainText("Grace Fielding");
    await ap.goto("/verify/JDA-2222-2222");
    await expect(ap.getByRole("alert").filter({ hasText: "No certificate found" })).toBeVisible();

    // Admin: correct the name, then revoke
    const adminCtx = await browser.newContext({ storageState: "tests/e2e/.auth/admin.json" });
    const ad = await adminCtx.newPage();
    await ad.goto(`/admin/certificates?q=${cert!.certificate_number}`);
    const row = ad.getByRole("listitem").filter({ hasText: cert!.certificate_number });
    await row.getByRole("button", { name: "Correct name" }).click();
    await row.getByLabel("Name on the certificate").fill("Grace A. Fielding");
    await row.getByRole("button", { name: "Save name" }).click();
    await expect(ad.getByRole("listitem").filter({ hasText: "Grace A. Fielding" })).toBeVisible();
    ad.once("dialog", (d) => d.accept("Issued in error"));
    await ad.getByRole("listitem").filter({ hasText: cert!.certificate_number }).getByRole("button", { name: "Revoke" }).click();
    await expect(ad.getByRole("listitem").filter({ hasText: cert!.certificate_number }).getByText("Revoked", { exact: true })).toBeVisible();
    await adminCtx.close();

    await ap.goto(`/verify/${cert!.certificate_number}`);
    await expect(ap.getByRole("status")).toContainText("Revoked certificate");
    await expect(ap.getByRole("status")).toContainText("Grace A. Fielding");
    await anon.close();

    await page.goto(`/certificates/${cert!.id}`);
    await expect(page.getByRole("alert").filter({ hasText: "Issued in error" })).toBeVisible();
  });
});

test("the certificate fits a phone screen without sideways scroll", async ({ page }) => {
  await page.goto("/verify");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
