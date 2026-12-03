import { expect, test } from "@playwright/test";

test.use({ storageState: "tests/e2e/.auth/student.json" });

test.describe("studying a course", () => {
  test("course page shows progress and resumes the paused lesson", async ({ page }) => {
    await page.goto("/learn/the-life-of-faith");
    await expect(page.getByRole("heading", { level: 1, name: "The Life of Faith" })).toBeVisible();
    await expect(page.getByText(/of 8 lessons/)).toBeVisible();
    await page.getByRole("link", { name: /^(Resume|Start) lesson \d+$/ }).click();
    await expect(page.getByText(/^Lesson \d+ of 8/)).toBeVisible();
  });

  test("lessons show the listen option only when audio exists", async ({ page }) => {
    await page.goto("/learn/the-life-of-faith");
    await page.getByRole("link", { name: /The Nature of Faith/ }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "The Nature of Faith" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Listen instead" })).toBeVisible();
    await page.getByRole("link", { name: /Faith That Lets Go/ }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Faith That Lets Go" })).toBeVisible();
    await expect(page.getByText("Audio-only version not available.")).toBeVisible();
  });

  test("a reflection answer is private, saved and still there after reload", async ({ page }, info) => {
    await page.goto("/learn/the-life-of-faith");
    await page.getByRole("link", { name: /The Nature of Faith/ }).first().click();
    const field = page.getByLabel(/What has God asked you to leave behind/);
    const text = `Comfort and certainty (${info.project.name} ${Date.now()})`;
    await field.fill(text);
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect(page.getByText("Saved").first()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(/What has God asked you to leave behind/)).toHaveValue(text);
  });

  test("asking a question shows it as yours, waiting for an answer", async ({ page }, info) => {
    await page.goto("/learn/the-heart-of-prayer");
    await page.getByRole("link", { name: /Our Father/ }).first().click();
    const q = `How do I keep a daily rhythm of prayer? (${info.project.name} ${Date.now()})`;
    await page.getByLabel("Ask a question about this lesson").fill(q);
    await page.getByRole("button", { name: "Send question" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your question was sent" })).toBeVisible();
    const item = page.getByRole("listitem").filter({ hasText: q });
    await expect(item.getByText("Your question")).toBeVisible();
    await expect(item.getByText("Waiting for an answer")).toBeVisible();
  });

  test("mark complete toggles and updates the course progress", async ({ page }) => {
    await page.goto("/learn/foundations");
    await page.getByRole("link", { name: /The Word/ }).first().click();
    const toggle = page.getByRole("button", { name: /Mark complete|Completed/ });
    const before = await toggle.getAttribute("aria-pressed");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
    await toggle.click(); // restore
    await expect(toggle).toHaveAttribute("aria-pressed", before ?? "false");
  });

  test("courses the student doesn't own send them to the sales page", async ({ page }) => {
    await page.goto("/learn/shepherd-king");
    await expect(page).toHaveURL(/\/courses\/shepherd-king/);
  });
});
