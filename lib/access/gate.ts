/**
 * Pre-launch access gate (adapted from b2b-babysitting). When
 * PRELAUNCH_ACCESS_CODE is set, every page needs a signed cookie obtained by
 * entering the code once at /access. Unset = public (the launch switch).
 * Web Crypto only, so it runs in proxy.ts and is unit-testable.
 */
export const ACCESS_COOKIE = "jda_prelaunch";
export const ACCESS_MAX_AGE_S = 60 * 60 * 24 * 30;

export function isExemptPath(pathname: string): boolean {
  return (
    pathname === "/access" ||
    pathname === "/api/access" ||
    // Own authentication: provider signatures or CRON_SECRET.
    pathname.startsWith("/api/webhooks/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline" ||
    pathname.startsWith("/icons/")
  );
}

const enc = new TextEncoder();

function toBase64Url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function accessToken(code: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(await crypto.subtle.sign("HMAC", key, enc.encode("jda-prelaunch-v1")));
}

export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function hasValidAccess(cookieValue: string | undefined, code: string): Promise<boolean> {
  if (!cookieValue) return false;
  return safeEqual(cookieValue, await accessToken(code));
}

/** Same-origin absolute paths only (blocks //evil, backslashes, control chars). */
export function safeNextPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
