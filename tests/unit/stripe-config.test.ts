import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("canSell", () => {
  it("needs both the secret key and the webhook secret", async () => {
    const { canSell, stripeConfigured } = await import("@/lib/stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect(canSell()).toBe(false);

    // A key alone (e.g. added by an integration) must not open checkout:
    // without the webhook secret no payment could ever grant access.
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect(stripeConfigured()).toBe(true);
    expect(canSell()).toBe(false);

    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
    expect(canSell()).toBe(true);
  });
});
