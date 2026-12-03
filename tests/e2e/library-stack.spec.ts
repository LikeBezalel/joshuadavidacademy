import { expect, test } from "@playwright/test";

test.use({ storageState: "tests/e2e/.auth/student.json" });

test("the library stack lists each course as a named link and opens it", async ({ page }) => {
  await page.goto("/library");
  const books = page.getByRole("link", { name: /lessons done|Not started|Finished|Paused/ }).filter({ visible: true });
  await expect(books.first()).toBeVisible();
  expect(await books.count()).toBeGreaterThanOrEqual(2);
  // Overlapping books: click the visible near edge rather than the centre.
  const first = books.first();
  const href = await first.getAttribute("href");
  await first.click({ position: { x: 30, y: 30 } });
  await page.waitForURL((u) => u.pathname === href);
});

test("with reduced motion the stack appears at once (no fly-in)", async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...(info.project.use as object), storageState: "tests/e2e/.auth/student.json", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/library");
  const item = page.locator("li.book-stack-item").filter({ visible: true }).first();
  await expect(item).toHaveCSS("opacity", "1", { timeout: 15000 });
  await expect(item).not.toHaveCSS("filter", /blur\(1[0-9]px\)/);
  await ctx.close();
});
