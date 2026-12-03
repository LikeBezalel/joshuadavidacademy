"use client";

import { useEffect, useState } from "react";

type Mode = "hidden" | "in-app" | "prompt" | "ios";

const IN_APP = /(FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp|Twitter|; wv\))/i;
const appName = (ua: string) =>
  /Instagram/i.test(ua) ? "Instagram" : /FBAN|FBAV|FB_IAB/i.test(ua) ? "Facebook" : /TikTok|musical_ly/i.test(ua) ? "TikTok" : /Snapchat/i.test(ua) ? "Snapchat" : /LinkedIn/i.test(ua) ? "LinkedIn" : "this app";

function detect(): { mode: Mode; app: string } {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return { mode: "hidden", app: "" };
  if (IN_APP.test(ua)) return { mode: "in-app", app: appName(ua) };
  if (window.__jdaInstall) return { mode: "prompt", app: "" };
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return { mode: "ios", app: "" };
  return { mode: "hidden", app: "" };
}

/**
 * "Add the academy to your home screen": Chrome/Android gets a real Install
 * button; iPhone/iPad gets the Share → Add to Home Screen steps; in-app
 * browsers (Instagram, Facebook…) get a nudge to open the real browser, where
 * sign-in and installing work properly. Renders nothing once installed.
 * `variant="notice"` shows only the in-app nudge (for the conference page).
 */
export function InstallApp({ variant = "card" }: { variant?: "card" | "notice" }) {
  const [state, setState] = useState<{ mode: Mode; app: string }>({ mode: "hidden", app: "" });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const update = () => setState(detect());
    update();
    window.addEventListener("jda:installable", update);
    window.addEventListener("appinstalled", update);
    return () => {
      window.removeEventListener("jda:installable", update);
      window.removeEventListener("appinstalled", update);
    };
  }, []);

  if (state.mode === "hidden" || (variant === "notice" && state.mode !== "in-app")) return null;

  if (state.mode === "in-app") {
    return (
      <div role="note" className="rounded-3xl border border-gold/50 bg-paper p-5 text-left sm:p-6">
        <p className="font-bold">You&rsquo;re browsing inside {state.app}.</p>
        <p className="mt-1 text-ink-soft">For the smoothest sign-in, open this page in your phone&rsquo;s browser: tap the <span className="font-bold">•••</span> menu, then <span className="font-bold">Open in browser</span> (or Open in Safari).</p>
        <button
          type="button"
          className="mt-4 min-h-12 rounded-full border border-line bg-cream px-5 font-display font-semibold"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              setCopied(true);
            } catch {
              /* clipboard blocked: the steps above still work */
            }
          }}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:p-7">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icon */}
      <img src="/icons/icon-192.png" alt="" width={56} height={56} className="size-14 rounded-2xl" />
      <div className="min-w-0 flex-1">
        <p className="text-[1.2rem] font-bold">Add the academy to your home screen</p>
        {state.mode === "ios" ? (
          <p className="mt-1 text-ink-soft">
            Tap the <span className="font-bold">Share</span> button <ShareGlyph /> in Safari, then choose <span className="font-bold">Add to Home Screen</span>.
          </p>
        ) : (
          <p className="mt-1 text-ink-soft">Open your courses in one tap, full screen, like an app.</p>
        )}
      </div>
      {state.mode === "prompt" && (
        <button
          type="button"
          className="min-h-12 shrink-0 rounded-full bg-ink px-6 font-display font-semibold text-paper"
          onClick={async () => {
            const e = window.__jdaInstall;
            if (!e) return;
            await e.prompt();
            await e.userChoice.catch(() => null);
            window.__jdaInstall = null;
            setState(detect());
          }}
        >
          Install
        </button>
      )}
    </div>
  );
}

function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-5 -translate-y-0.5 align-middle" aria-label="(square with an arrow pointing up)" role="img" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}
