import { expect, test } from "@playwright/test";

test.describe("public course page", () => {
  test("anyone can read the course and its lesson outline", async ({ page }) => {
    await page.goto("/courses");
    await page.getByRole("link", { name: /The Life of Faith/ }).first().click();
    await expect(page).toHaveURL(/\/courses\/the-life-of-faith$/);
    await expect(page.getByRole("heading", { level: 1, name: "The Life of Faith" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lessons" })).toBeVisible();
    await expect(page.getByText("Faith That Builds")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("an unknown course is a 404", async ({ page }) => {
    const res = await page.goto("/courses/no-such-course");
    expect(res?.status()).toBe(404);
  });

  test.describe("signed in", () => {
    test.use({ storageState: "tests/e2e/.auth/student.json" });

    test("a course the student owns links to the course, not checkout", async ({ page }) => {
      await page.goto("/courses/the-life-of-faith");
      await expect(page.getByRole("link", { name: "Go to course" })).toHaveAttribute("href", "/learn/the-life-of-faith");
      await expect(page.getByRole("button", { name: /Enroll/ })).toHaveCount(0);
    });

    test("checkout never grants access by itself", async ({ page, request }) => {
      await page.goto("/courses/shepherd-king");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Not enrolled: the learning area sends them back to the sales page.
      await page.goto("/learn/shepherd-king");
      await expect(page).toHaveURL(/\/courses\/shepherd-king/);
      // A forged success URL shows a neutral message and no course.
      await page.goto("/checkout/success?session_id=cs_test_forged123");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: "Start the course" })).toHaveCount(0);
      // Cross-site POST to checkout is refused.
      const res = await request.post("/api/checkout", { form: { courseId: "00000000-0000-4000-8000-000000000000" }, headers: { origin: "https://evil.example" }, maxRedirects: 0 });
      expect(res.status()).toBe(403);
    });
  });
});
