import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.SUPABASE_SECRET_KEY ??= "test-secret";
const { allowedRecipient } = await import("@/lib/email/outbox");
const { unsubscribeToken, checkUnsubscribeToken } = await import("@/lib/email/tokens");

describe("staging allowlist", () => {
  it("allows everyone when unset", () => expect(allowedRecipient("a@b.com", "")).toBe(true));
  it("matches exact addresses and @domains, case-insensitively", () => {
    const list = "Pastor@Example.org, @shepherd.test";
    expect(allowedRecipient("pastor@example.org", list)).toBe(true);
    expect(allowedRecipient("anyone@SHEPHERD.test", list)).toBe(true);
    expect(allowedRecipient("someone@example.org", list)).toBe(false);
    expect(allowedRecipient("x@evilshepherd.test.com", list)).toBe(false);
  });
});

describe("unsubscribe tokens", () => {
  const u = "6f0c1c7e-1111-4222-8333-944444444444";
  it("round-trips per user and list", () => {
    const t = unsubscribeToken(u, "announcements");
    expect(checkUnsubscribeToken(u, "announcements", t)).toBe(true);
    expect(checkUnsubscribeToken(u, "reminders", t)).toBe(false);
    expect(checkUnsubscribeToken("6f0c1c7e-1111-4222-8333-955555555555", "announcements", t)).toBe(false);
    expect(checkUnsubscribeToken(u, "announcements", t.slice(1))).toBe(false);
  });
});
