import { expect, test } from "@playwright/test";

test.use({ storageState: "tests/e2e/.auth/admin.json" });

const PAGES = ["/admin", "/admin/courses", "/admin/questions", "/admin/students", "/admin/orders", "/admin/certificates", "/admin/analytics", "/admin/announcements", "/admin/emails", "/admin/settings", "/admin/administrators", "/admin/audit"];

test("every admin page renders without horizontal scroll", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});

test.describe("people and Q&A", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "flows run once on desktop"));

  test("a student's question is answered, shared, and shown back to them", async ({ page, browser }) => {
    const body = `Admin E2E question ${Date.now()}: what does “abide” mean here?`;
    const student = await browser.newContext({ storageState: "tests/e2e/.auth/student.json" });
    const sp = await student.newPage();
    await sp.goto("/learn/the-life-of-faith");
    await sp.getByRole("link", { name: /Faith That Builds/ }).first().click();
    await sp.getByLabel("Ask a question about this lesson").fill(body);
    await sp.getByRole("button", { name: "Send question" }).click();
    await expect(sp.getByRole("status").filter({ hasText: "Your question was sent" })).toBeVisible();

    await page.goto("/admin/questions");
    const card = page.getByRole("article").filter({ hasText: body });
    await expect(card).toBeVisible();
    await expect(card.getByText("Ruth Example")).toBeVisible();
    await card.getByRole("textbox", { name: "Answer" }).fill("To abide is to remain — to make your home in Him.");
    await card.getByLabel(/Share with the class/).check();
    await card.getByRole("button", { name: "Post answer" }).click();
    await expect(page.getByText("Answer posted.", { exact: false })).toBeVisible();

    await page.goto("/admin/questions?status=answered");
    await expect(page.getByRole("article").filter({ hasText: body }).getByText("Shared with class")).toBeVisible();

    await sp.reload();
    const mine = sp.getByRole("listitem").filter({ hasText: body });
    await expect(mine.getByText("To abide is to remain", { exact: false })).toBeVisible();
    await expect(mine.getByText("Ministry Team")).toBeVisible();
    await student.close();
  });

  test("grant access by email creates the account; then remove it", async ({ page }) => {
    page.on("dialog", (d) => void d.accept(d.type() === "prompt" ? "E2E cleanup" : undefined));
    const email = `e2e-grant-${Date.now()}@example.com`;
    await page.goto("/admin/students");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Course", { exact: true }).selectOption({ label: "The Heart of Prayer" });
    await page.getByLabel("Type", { exact: true }).selectOption("scholarship");
    await page.getByLabel(/^Note/).fill("Conference volunteer");
    await page.getByRole("button", { name: "Grant access" }).click();
    await expect(page.getByText("Access granted.", { exact: false })).toBeVisible();

    await page.getByLabel("Search by name or email").fill(email);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("link", { name: email }).click();
    await expect(page.getByRole("heading", { level: 1, name: email })).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: "The Heart of Prayer" });
    await expect(row.getByText("Active", { exact: true })).toBeVisible();
    await expect(row.getByText(/Scholarship/)).toBeVisible();

    await row.getByRole("button", { name: "Remove access" }).click();
    await expect(row.getByText("Ended", { exact: true })).toBeVisible();

    await page.goto("/admin/audit");
    await expect(page.getByRole("cell", { name: "access.revoke" }).first()).toBeVisible();
  });

  test("administrators: unknown emails are refused; the last admin can't be removed", async ({ page }) => {
    await page.goto("/admin/administrators");
    page.on("dialog", (d) => void d.accept());
    await page.getByLabel("Email", { exact: true }).fill("nobody-here@example.com");
    await page.getByRole("button", { name: "Add administrator" }).click();
    await expect(page.getByText("No account uses that email yet.", { exact: false })).toBeVisible();
    // Only one admin in the demo data: no Remove button is offered.
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  });
});
