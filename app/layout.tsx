import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Inter_Tight } from "next/font/google";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const display = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", weight: ["500", "600", "700", "800"], display: "swap" });
const body = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-atkinson", weight: ["400", "500", "700"], style: ["normal", "italic"], display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: "Joshua David Academy", template: "%s · Joshua David Academy" },
  description: "Self-paced Bible teaching courses. Watch or listen, reflect, and grow deeper in your faith.",
  applicationName: "Joshua David Academy",
  appleWebApp: { capable: true, title: "JD Academy", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Large share cards; the images come from the opengraph-image files.
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#f3f0e8", // the app is light-only
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
