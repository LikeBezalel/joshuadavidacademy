import { expect, test } from "@playwright/test";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "UA-specific checks set their own device"));

test("manifest is installable: name, start URL, any + maskable icons that exist", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: "Joshua David Academy", start_url: "/home", display: "standalone" });
  const purposes = m.icons.map((i: { purpose: string }) => i.purpose);
  expect(purposes).toContain("maskable");
  expect(m.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.status(), icon.src).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  const sw = await request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-store");
  expect(await request.get("/offline.html").then((r) => r.status())).toBe(200);
});

test("inside Instagram, the conference page says to open the real browser", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.0.0",
  });
  const page = await ctx.newPage();
  await page.goto("/conference");
  await expect(page.getByRole("note").getByText("You’re browsing inside Instagram.")).toBeVisible();
  await ctx.close();
});

test("on an iPhone in Safari, the account page shows the Add to Home Screen steps; on desktop it shows nothing", async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: "tests/e2e/.auth/student.json",
    viewport: { width: 390, height: 844 },
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  });
  const page = await ctx.newPage();
  await page.goto("/account");
  await expect(page.getByText("Add the academy to your home screen")).toBeVisible();
  await expect(page.getByText("Add to Home Screen", { exact: true })).toBeVisible();
  await ctx.close();

  const desk = await browser.newContext({ storageState: "tests/e2e/.auth/student.json" });
  const p2 = await desk.newPage();
  await p2.goto("/account");
  await expect(p2.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
  await expect(p2.getByText("Add the academy to your home screen")).toHaveCount(0);
  await desk.close();
});
