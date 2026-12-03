import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Shared Sentry settings for browser, server and edge (PLAN §4.9: errors and
 * alerts, nothing more). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
 *
 * Privacy (PLAN §4.8): since SDK v11 the defaults collect cookies, headers,
 * request/response bodies, query strings and user info. Here that would mean
 * session cookies and server-action bodies, which can carry reflections and
 * questions. All of it is switched off, and beforeSend strips anything that
 * still slips in. No tracing (URLs carry search queries) and no Session
 * Replay.
 */
export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

export function scrub(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    if (event.request.url) event.request.url = event.request.url.split("?")[0];
  }
  delete event.user;
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .filter((b) => b.category !== "console" && b.category !== "ui.input")
      .map((b) => (typeof b.data?.url === "string" ? { ...b, data: { ...b.data, url: b.data.url.split("?")[0] } } : b));
  }
  return event;
}

export const sentryOptions = {
  dsn: sentryDsn,
  enabled: !!sentryDsn,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV,
  tracesSampleRate: 0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
  },
  beforeSend: scrub,
};
