"use client";

import { useEffect } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window { __jdaInstall?: InstallEvent | null }
}

/**
 * Registers /sw.js in production only (in dev it would cache hot-reloaded
 * chunks), and keeps Chrome's install prompt for the Install button, which may
 * mount after the event has fired.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault();
      window.__jdaInstall = e as InstallEvent;
      window.dispatchEvent(new Event("jda:installable"));
    };
    const installed = () => { window.__jdaInstall = null; };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", installed);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}
