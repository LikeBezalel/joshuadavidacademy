import { describe, expect, it } from "vitest";
import { accessToken, hasValidAccess, isExemptPath, safeEqual, safeNextPath } from "@/lib/access/gate";
import { mapAuthError, validateEmail } from "@/lib/auth-errors";

describe("pre-launch gate", () => {
  it("issues a token that validates only for the same code", async () => {
    const t = await accessToken("preview-2026");
    expect(await hasValidAccess(t, "preview-2026")).toBe(true);
    expect(await hasValidAccess(t, "other")).toBe(false);
    expect(await hasValidAccess(undefined, "preview-2026")).toBe(false);
    expect(t).not.toContain("preview-2026");
  });
  it("compares in constant shape, including length differences", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
  it("exempts only the gate, webhooks, cron and static assets", () => {
    for (const p of ["/access", "/api/access", "/api/webhooks/stripe", "/api/cron/email", "/_next/static/x.js"]) expect(isExemptPath(p)).toBe(true);
    for (const p of ["/", "/home", "/api/checkout", "/access/x", "/api/webhooksx"]) expect(isExemptPath(p)).toBe(false);
  });
  it("only allows same-origin next paths", () => {
    expect(safeNextPath("/learn/a/b?x=1", "/")).toBe("/learn/a/b?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "evil", "/a\nb", null, undefined, ""]) expect(safeNextPath(bad, "/home")).toBe("/home");
  });
});

describe("sign-in messages", () => {
  it("maps rate limits with the wait time", () => {
    expect(mapAuthError({ status: 429, message: "For security purposes, you can only request this after 13 seconds." }, "send")).toBe("Too many attempts. Please wait 13 seconds and try again.");
    expect(mapAuthError({ code: "over_email_send_rate_limit" }, "send")).toMatch(/wait a minute/);
  });
  it("maps network failures, expired codes and bad emails without leaking details", () => {
    expect(mapAuthError({ status: 0 }, "verify")).toMatch(/couldn't reach/);
    expect(mapAuthError({ code: "otp_expired", message: "Token has expired or is invalid" }, "verify")).toMatch(/expired or isn't right/);
    expect(mapAuthError({ code: "email_address_invalid" }, "send")).toBe("That email address doesn't look right.");
    expect(mapAuthError({ status: 500, message: "db error: relation x" }, "send")).toBe("We couldn't send a code. Please try again.");
  });
  it("validates emails", () => {
    expect(validateEmail("")).toBe("Enter your email address.");
    expect(validateEmail("a@b")).not.toBeNull();
    expect(validateEmail(" ruth@example.com ")).toBeNull();
  });
});
