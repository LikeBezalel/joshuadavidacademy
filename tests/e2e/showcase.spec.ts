import { expect, test } from "@playwright/test";

// Seeded catalog order: The Life of Faith (featured), The Heart of Prayer, Shepherd King, Foundations.
type Page = import("@playwright/test").Page;
const centred = (page: Page) => page.locator('[data-stage] [data-index] a[tabindex="0"]');
/** Open a page and wait until the stage has hydrated (keys and clicks are live). */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("[data-stage][data-ready]")).toBeAttached();
}

test.describe("showcase: homepage carousel and course stage", () => {
  test("arrow keys turn the carousel and Enter opens the centred course", async ({ page }) => {
    await visit(page, "/");
    await expect(page.getByRole("heading", { level: 1, name: /Modern study/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "The Life of Faith" })).toBeVisible();

    await centred(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { level: 2, name: "The Heart of Prayer" })).toBeVisible();
    await expect(centred(page)).toHaveAccessibleName("The Heart of Prayer");
    await expect(centred(page)).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/courses\/the-heart-of-prayer$/);
    await expect(page.getByRole("heading", { level: 1, name: "The Heart of Prayer" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lessons" })).toBeVisible();
  });

  test("opening a cover and going back restores the same course in the carousel", async ({ page }) => {
    await visit(page, "/");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { level: 2, name: "Shepherd King" })).toBeVisible();
    await centred(page).click({ position: { x: 30, y: 30 } });
    await expect(page).toHaveURL(/\/courses\/shepherd-king$/);
    await expect(page.getByRole("heading", { level: 1, name: "Shepherd King" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1, name: /Modern study/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Shepherd King" })).toBeVisible();
    await expect(centred(page)).toHaveAccessibleName("Shepherd King");
  });

  test("a direct link opens the course; arrows move between courses and Escape returns", async ({ page }) => {
    await visit(page, "/courses/the-heart-of-prayer");
    await expect(page.getByRole("heading", { level: 1, name: "The Heart of Prayer" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Next/ }).filter({ hasText: "Shepherd King" })).toBeVisible();

    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/courses\/shepherd-king$/);
    await expect(page.getByRole("heading", { level: 1, name: "Shepherd King" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/courses\/the-heart-of-prayer$/);
    await expect(page.getByRole("heading", { level: 1, name: "The Heart of Prayer" })).toBeVisible();

    await page.waitForTimeout(1100); // let the swap settle (navigation is ignored mid-transition)
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 2, name: "The Heart of Prayer" })).toBeVisible();
  });

  test("Read the back turns the book and back again", async ({ page }) => {
    await visit(page, "/courses/the-life-of-faith");
    const toggle = page.getByRole("button", { name: "Read the back" });
    await toggle.click();
    await expect(page.getByRole("button", { name: "See the front" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "See the front" }).click();
    await expect(page.getByRole("button", { name: "Read the back" })).toHaveAttribute("aria-pressed", "false");
  });

  test("dragging the carousel selects a neighbour", async ({ page, isMobile }) => {
    test.skip(isMobile, "pointer drag is exercised on desktop");
    await visit(page, "/");
    const box = (await centred(page).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2 - i * 40, y);
    await page.mouse.up();
    await expect(page.getByRole("heading", { level: 2, name: "The Heart of Prayer" })).toBeVisible();
    // The drag doesn't count as a click on a cover.
    await expect(page).toHaveURL(/\/$/);
  });

  test("with reduced motion the course appears without the flight", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await visit(page, "/");
    await centred(page).click({ position: { x: 30, y: 30 } });
    await expect(page.getByRole("heading", { level: 1, name: "The Life of Faith" })).toBeVisible({ timeout: 2000 });
    await expect(page).toHaveURL(/\/courses\/the-life-of-faith$/);
    await context.close();
  });

  test("covers and course links work without the transition (new tab, no script)", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Shepherd King" }).first()).toHaveAttribute("href", "/courses/shepherd-king");
    await page.goto("/courses/shepherd-king");
    await expect(page.getByRole("heading", { level: 1, name: "Shepherd King" })).toBeVisible();
    await context.close();
  });
});

test.describe("showcase: signed in", () => {
  test.use({ storageState: "tests/e2e/.auth/student.json" });

  test("an owned course offers Go to course instead of Enroll", async ({ page }) => {
    await visit(page, "/");
    await expect(page.getByRole("heading", { level: 2, name: "The Life of Faith" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to course" })).toHaveAttribute("href", "/learn/the-life-of-faith");
    await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
  });
});
