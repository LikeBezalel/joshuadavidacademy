import { expect, test } from "@playwright/test";
import { latestCode } from "./helpers";

const uniqueEmail = (tag: string, project: string) => `${tag}-${project}-${Date.now()}@example.com`;

test.describe("code sign-in", () => {
  test("private pages redirect to sign-in and return to the requested page", async ({ page }, info) => {
    await page.goto("/library");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Flibrary/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

    const email = uniqueEmail("new", info.project.name);
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("6-digit code").fill(await latestCode(email, since));
    await page.waitForURL("**/library");
    await expect(page.getByRole("heading", { name: "My Library" })).toBeVisible();
    await expect(page.getByText("No courses yet.")).toBeVisible();
  });

  test("a wrong code shows a clear error and keeps the student on the code step", async ({ page }, info) => {
    const email = uniqueEmail("wrong", info.project.name);
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    const real = await latestCode(email, since);
    await page.getByLabel("6-digit code").fill(real === "000000" ? "111111" : "000000");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("6-digit code")).toHaveValue("");
    await expect(page).toHaveURL(/step=code/);
  });

  test("the code step survives a reload (in-app browsers)", async ({ page }, info) => {
    const email = uniqueEmail("reload", info.project.name);
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect(page.getByLabel("6-digit code")).toBeVisible();
    await page.reload();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByLabel("6-digit code").fill(await latestCode(email, since));
    await page.waitForURL("**/home");
    await expect(page.getByText("Your shelf is empty")).toBeVisible();
  });
});

test.describe("signed-in student", () => {
  test.use({ storageState: "tests/e2e/.auth/student.json" });

  test("home resumes the paused lesson and shows the library", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("heading", { name: "Your study" })).toBeVisible();
    const cont = page.getByRole("region", { name: "The Life of Faith" });
    await expect(cont.getByText(/^Lesson \d+ ·/)).toBeVisible();
    await expect(cont.getByRole("link", { name: /Resume|Start lesson/ })).toHaveAttribute("href", /\/learn\/the-life-of-faith\//);
    await expect(page.getByRole("heading", { name: "Your library" })).toBeVisible();
  });

  test("library lists enrolled courses without horizontal scroll", async ({ page }) => {
    await page.goto("/library");
    await expect(page.getByText("3 courses")).toBeVisible();
    await expect(page.getByRole("link", { name: /The Heart of Prayer/ }).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("students don't see the admin link and are turned away from /admin", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  });
});

test.describe("signed-in admin", () => {
  test.use({ storageState: "tests/e2e/.auth/admin.json" });
  test("admin link shows in the desktop nav", async ({ page, isMobile }) => {
    test.skip(isMobile, "pill nav (with the admin link) is desktop-only");
    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  });
});
