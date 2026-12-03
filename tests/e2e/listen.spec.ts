import { expect, test } from "@playwright/test";

test.use({ storageState: "tests/e2e/.auth/student.json" });

// Needs the demo audio (npm run seed:demo with ffmpeg available).
test.describe("listening", () => {
  test("turntable plays, continues into the next lesson and saves progress", async ({ page }) => {
    await page.goto("/listen");
    await expect(page.getByRole("heading", { level: 1, name: "Listen" })).toBeVisible();
    await page.getByRole("link", { name: /3\. Faith That Builds/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Faith That Builds" })).toBeVisible();

    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime), { timeout: 10_000 }).toBeGreaterThan(1);

    // Next lesson swaps the source in place and keeps playing.
    await page.getByRole("button", { name: "Next lesson" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Nature of Faith" })).toBeVisible();
    await expect(page).toHaveURL(/lesson=/);
    await expect.poll(() => page.evaluate(() => !document.querySelector("audio")!.paused), { timeout: 10_000 }).toBe(true);

    await page.getByRole("button", { name: "Pause", exact: true }).click();
    // The pause saved the position: reloading resumes there (not at 0).
    await page.reload();
    await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime), { timeout: 10_000 }).toBeGreaterThan(1);
  });

  test("a lesson without audio says so and offers the video", async ({ page }) => {
    await page.goto("/listen");
    await page.getByRole("link", { name: /6\. Faith That Lets Go/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Faith That Lets Go" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Audio player" }).getByText("Audio-only version not available.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Watch the video" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toHaveCount(0);
  });

  test("courses with no audio collapse to one clear line", async ({ page }) => {
    await page.goto("/listen");
    await expect(page.getByText("Audio-only version not available for this course yet.").first()).toBeVisible();
  });
});
