/**
 * Runs before every request:
 *  1. Pre-launch gate (only while PRELAUNCH_ACCESS_CODE is set).
 *  2. Refreshes the Supabase session cookie (@supabase/ssr guide).
 *  3. Marks signed-in and private routes `Cache-Control: private, no-store`.
 * Authorization is NOT done here: every page/action checks requireUser /
 * requireAdmin against the database.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, hasValidAccess, isExemptPath } from "@/lib/access/gate";

const PRIVATE_PREFIXES = ["/home", "/library", "/listen", "/learn", "/account", "/admin", "/api/", "/checkout", "/certificates"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const gateCode = process.env.PRELAUNCH_ACCESS_CODE;
  if (gateCode && !isExemptPath(pathname) && !(await hasValidAccess(request.cookies.get(ACCESS_COOKIE)?.value, gateCode))) {
    if (pathname.startsWith("/api/") || request.method !== "GET") {
      return NextResponse.json({ ok: false, code: "access_required" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/access";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    const res = NextResponse.redirect(url);
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  let response = NextResponse.next({ request });
  // Webhooks and cron routes carry their own authentication and no session.
  if (!pathname.startsWith("/api/webhooks/") && !pathname.startsWith("/api/cron/")) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    });
    // Refreshes an expiring session. Do not remove (see @supabase/ssr docs).
    await supabase.auth.getClaims();
  }

  if (gateCode) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (PRIVATE_PREFIXES.some((p) => pathname.startsWith(p))) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)"],
};
