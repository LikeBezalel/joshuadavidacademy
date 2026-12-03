import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrub, sentryOptions } from "@/lib/sentry-options";

describe("Sentry privacy", () => {
  it("is off without a DSN and never traces", () => {
    expect(sentryOptions.tracesSampleRate).toBe(0);
    expect(sentryOptions.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
  });

  it("strips request bodies, cookies, headers, query strings, user and console breadcrumbs", () => {
    const event = {
      type: undefined,
      user: { id: "u1", email: "student@example.com" },
      request: { url: "https://x.test/search?q=my+private+thought", data: { response: "my reflection" }, cookies: { "sb-auth": "token" }, headers: { cookie: "sb-auth=token" }, query_string: "q=x" },
      breadcrumbs: [
        { category: "console", message: "student@example.com" },
        { category: "fetch", data: { url: "/api/thing?email=a@b.c" } },
        { category: "navigation", data: { from: "/home", to: "/library" } },
      ],
    } as unknown as ErrorEvent;
    const out = scrub(event);
    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ url: "https://x.test/search" });
    expect(out.breadcrumbs).toEqual([{ category: "fetch", data: { url: "/api/thing" } }, { category: "navigation", data: { from: "/home", to: "/library" } }]);
    expect(JSON.stringify(out)).not.toMatch(/reflection|token|example\.com|private/);
  });
});
