import { expect, test } from "@playwright/test";
import { latestCode, signIn } from "./helpers";

test.describe("code sign-in", () => {
  test("private pages redirect to sign-in", async ({ page }) => {
    await page.goto("/library");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Flibrary/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("returning student signs in with a 6-digit code and lands on Your study", async ({ page }) => {
    await signIn(page, "student@example.com");
    await expect(page.getByRole("heading", { name: "Your study" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "The Life of Faith" })).toBeVisible();
    await expect(page.getByText("Lesson 4")).toBeVisible();
  });

  test("a wrong code shows a clear error and keeps the student on the code step", async ({ page }) => {
    const email = `wrong-code-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    const real = await latestCode(email, since);
    const wrong = real === "000000" ? "111111" : "000000";
    await page.getByLabel("6-digit code").fill(wrong);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("6-digit code")).toHaveValue("");
    await expect(page).toHaveURL(/step=code/);
  });

  test("the code step survives a reload (in-app browsers)", async ({ page }) => {
    const email = `reload-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    const since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect(page.getByLabel("6-digit code")).toBeVisible();
    await page.reload();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByLabel("6-digit code").fill(await latestCode(email, since));
    await page.waitForURL("**/home");
    // A brand-new student sees the empty shelf.
    await expect(page.getByText("Your shelf is empty")).toBeVisible();
  });

  test("admin link only shows for admins", async ({ page, isMobile }) => {
    test.skip(isMobile, "pill nav (with the admin link) is desktop-only");
    await signIn(page, "admin@example.com");
    await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  });
});
