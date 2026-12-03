"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort error page (replaces the root layout), reported to Sentry. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#f3f0e8", color: "#141311", fontFamily: "'Helvetica Neue', Arial, sans-serif", textAlign: "center", padding: "24px 16px", boxSizing: "border-box" }}>
        <main>
          <h1 style={{ fontSize: "clamp(2rem, 8vw, 3rem)", letterSpacing: "-0.03em", margin: "0 0 12px" }}>Something went wrong</h1>
          <p style={{ color: "#5e5a52", maxWidth: "28rem", margin: "0 auto", lineHeight: 1.6 }}>We&rsquo;ve been notified. Please try again; your progress is saved.</p>
          <button type="button" onClick={reset} style={{ marginTop: 24, minHeight: 52, padding: "0 28px", border: 0, borderRadius: 999, background: "#141311", color: "#fbfaf6", fontSize: "1.05rem", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
