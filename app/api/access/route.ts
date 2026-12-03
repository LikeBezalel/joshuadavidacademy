import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE_S, accessToken, safeEqual, safeNextPath } from "@/lib/access/gate";

/** Pre-launch gate: exchange the shared access code for a signed cookie. */
export async function POST(request: NextRequest) {
  const code = process.env.PRELAUNCH_ACCESS_CODE;
  const form = await request.formData();
  const next = safeNextPath(String(form.get("next") ?? ""), "/");
  if (!code) return NextResponse.redirect(new URL(next, request.url), 303);

  const given = String(form.get("code") ?? "").trim();
  if (!safeEqual(given, code)) {
    // Small fixed delay slows guessing; the code is a launch gate, not an account secret.
    await new Promise((r) => setTimeout(r, 600));
    const url = new URL("/access", request.url);
    url.searchParams.set("next", next);
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url, 303);
  }
  const res = NextResponse.redirect(new URL(next, request.url), 303);
  res.cookies.set(ACCESS_COOKIE, await accessToken(code), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_S,
  });
  return res;
}
