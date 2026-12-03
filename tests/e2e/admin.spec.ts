import { expect, test } from "@playwright/test";

test.use({ storageState: "tests/e2e/.auth/admin.json" });

const fixture = (f: string) => `tests/e2e/fixtures/${f}`;

test.describe("admin: courses and lessons", () => {
  test("students can't open the admin area", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/student.json" });
    const page = await ctx.newPage();
    await page.goto("/admin/courses");
    await expect(page).not.toHaveURL(/\/admin/);
    await ctx.close();
  });

  test("create a course, build a lesson with audio, PDF, prompt and transcript, publish, then clean up", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "authoring flow runs once (desktop); mobile covers navigation");
    const title = `E2E Course ${Date.now()}`;
    page.on("dialog", (d) => void d.accept());

    await page.goto("/admin/courses");
    await page.getByRole("button", { name: "New course" }).click();
    await page.getByLabel("Course title").fill(title);
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();

    // Cover image (signed upload into the public covers bucket).
    await page.locator("#cover-file-front").setInputFiles(fixture("cover.png"));
    await expect(page.getByText("Image updated.")).toBeVisible();
    // Optional back cover, in its own slot.
    await page.locator("#cover-file-back").setInputFiles(fixture("cover.png"));
    await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();

    // Signature colour: suggested from the uploaded cover, then saved with the details.
    await page.getByRole("button", { name: "Pick from cover" }).click();
    await expect(page.getByLabel("Signature colour (hex)")).toHaveValue(/^#[0-9a-f]{6}$/);

    // Price + details.
    await page.getByLabel("Price (USD)").fill("39");
    await page.getByLabel("Subtitle").fill("A short test course");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    // Lesson.
    await page.getByLabel("New lesson title").fill("Opening Lesson");
    await page.getByRole("button", { name: "Add lesson" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Opening Lesson" })).toBeVisible();
    await expect(page.getByText("Video hosting isn’t connected yet.", { exact: false })).toBeVisible();

    // Audio: resumable signed upload, duration read in the browser.
    await page.locator("#audio-file").setInputFiles(fixture("sample.m4a"));
    await expect(page.getByText("Audio added.", { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Length 0:0[34]/)).toBeVisible();

    // PDF.
    await page.getByLabel("Title", { exact: true }).nth(1).fill("Study guide");
    await page.locator("#pdf-file").setInputFiles(fixture("guide.pdf"));
    await expect(page.getByText("File added.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Study guide" })).toBeVisible();

    // Prompt + transcript.
    await page.getByLabel("New prompt").fill("What is one step of faith you can take this week?");
    await page.getByRole("button", { name: "Add prompt" }).click();
    await expect(page.getByText("What is one step of faith you can take this week?")).toBeVisible();
    await page.getByRole("textbox", { name: "Transcript" }).fill("In the beginning was the Word.");
    await page.getByRole("button", { name: "Save transcript" }).click();
    await expect(page.getByText("Transcript saved.")).toBeVisible();

    // Publish the lesson, then the course.
    await page.getByLabel(/^Published/).check();
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await page.getByRole("link", { name: `← ${title}` }).click();
    await expect(page.getByRole("link", { name: /Opening Lesson/ })).toBeVisible();
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("Published: listed in the catalog and on sale.")).toBeVisible();

    // Clean up: back to draft, unpublish + delete the lesson, delete the course.
    await page.getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Draft: only administrators can see it.")).toBeVisible();
    await page.getByRole("link", { name: /Opening Lesson/ }).click();
    await page.getByLabel(/^Published/).uncheck();
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Delete lesson" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await page.getByRole("button", { name: "Delete draft" }).click();
    await expect(page).toHaveURL(/\/admin\/courses$/);
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test("a course with students can't go back to draft", async ({ page }) => {
    await page.goto("/admin/courses");
    await page.getByRole("link", { name: /The Life of Faith/ }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "The Life of Faith" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to draft" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
  });
});
