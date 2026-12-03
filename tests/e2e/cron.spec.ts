import { expect, test } from "@playwright/test";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "API checks run once"));

for (const path of ["/api/cron/reconcile", "/api/cron/emails", "/api/cron/reminders"]) {
  test(`${path} refuses callers without the cron secret`, async ({ request }) => {
    expect((await request.get(path)).status()).toBe(401);
    expect((await request.get(path, { headers: { authorization: "Bearer wrong-secret-0123456789" } })).status()).toBe(401);
  });
}
