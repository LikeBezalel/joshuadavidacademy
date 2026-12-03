import type { NextRequest } from "next/server";

/**
 * True when a state-changing request comes from this site: the Origin header
 * (sent by browsers on POST) must match the host the request was sent to.
 * A missing Origin (non-browser clients) is allowed; those still need a valid
 * session cookie, and the JSON content-type requirement blocks form posts.
 */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
