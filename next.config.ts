import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Local E2E opens the dev server at 127.0.0.1 (dev-only setting; ignored in production).
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  // The certificate PDF and the share images read their fonts from disk at runtime.
  outputFileTracingIncludes: {
    "/certificates/*/pdf": ["./lib/certificate/fonts/**/*"],
    "/opengraph-image*": ["./lib/certificate/fonts/**/*"],
    "/**/opengraph-image*": ["./lib/certificate/fonts/**/*"],
  },
  images: {
    // Next 16 refuses to optimize images from private IPs (SSRF guard). Only a
    // local Supabase (development and E2E) needs it; a hosted project never does.
    dangerouslyAllowLocalIP: supabaseUrl ? ["127.0.0.1", "localhost"].includes(supabaseUrl.hostname) : false,
    // Public course covers live in the public `covers` bucket (Decision 3).
    remotePatterns: supabaseUrl
      ? [{ protocol: supabaseUrl.protocol.replace(":", "") as "http" | "https", hostname: supabaseUrl.hostname, port: supabaseUrl.port, pathname: "/storage/v1/object/public/covers/**" }]
      : [],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Service worker: always revalidated so a fix ships on the next visit (Next.js PWA guide).
      { source: "/sw.js", headers: [{ key: "Content-Type", value: "application/javascript; charset=utf-8" }, { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
};

// Sentry build plugin: uploads source maps only when SENTRY_AUTH_TOKEN is set
// (otherwise the build is unchanged), and deletes them afterwards so they are
// never served publicly.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
});
