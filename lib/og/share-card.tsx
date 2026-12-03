import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CoverTheme } from "@/components/course/course-art";
import { landscape } from "@/components/course/landscape";

/** Share images (Open Graph): 1200x630 PNG, the size the major platforms crop to. */
export const OG_SIZE = { width: 1200, height: 630 };

export const INK = "#141311";
export const CREAM = "#f3f0e8";
export const MUTED = "#5e5a52";
export const GOLD = "#c9a35b";
export const GOLD_DEEP = "#8a6a2e";

/** Same values as the .cover-* themes in app/globals.css (Satori can't read CSS variables). */
const THEMES: Record<CoverTheme, { sky: [string, string, string]; hill: [string, string, string]; inkOn: string }> = {
  gold: { sky: ["#f6efdf", "#e7c98d", "#c58a3a"], hill: ["#d8a24d", "#a8722e", "#6b4a22"], inkOn: "#1d160c" },
  rose: { sky: ["#f3e6de", "#d9a98f", "#9a6a55"], hill: ["#c08770", "#8d5a47", "#573629"], inkOn: "#1f120d" },
  sage: { sky: ["#eef0e4", "#c9cfae", "#8c9472"], hill: ["#a9b38c", "#6f7a55", "#46503a"], inkOn: "#151a10" },
  olive: { sky: ["#f1eedc", "#d4cc95", "#8d8a4b"], hill: ["#9fa064", "#6a6d3c", "#3f4325"], inkOn: "#16170c" },
  dusk: { sky: ["#ece4e6", "#c7aeb3", "#6f5a67"], hill: ["#8e7480", "#5d4855", "#332631"], inkOn: "#fbfaf6" },
};

export function themeOf(theme: string): CoverTheme {
  return theme in THEMES ? (theme as CoverTheme) : "gold";
}

export function coverInk(theme: CoverTheme) {
  return THEMES[theme].inkOn;
}

/** The course's generated landscape as an SVG data URL (400x500 canvas), matching CourseArt. */
export function landscapeDataUrl(slug: string, theme: CoverTheme) {
  const t = THEMES[theme];
  const { sunX, sunY, ridges } = landscape(slug);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500">
<defs>
<linearGradient id="s" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset="0.55" stop-color="${t.sky[1]}"/><stop offset="1" stop-color="${t.sky[2]}"/></linearGradient>
<radialGradient id="u" cx="${sunX / 400}" cy="${sunY / 500}" r="0.55"><stop offset="0" stop-color="#fffaf0" stop-opacity="0.95"/><stop offset="0.35" stop-color="#fff4dc" stop-opacity="0.45"/><stop offset="1" stop-color="#fff4dc" stop-opacity="0"/></radialGradient>
<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.hill[0]}" stop-opacity="0.85"/><stop offset="1" stop-color="${t.hill[1]}"/></linearGradient>
<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.hill[1]}" stop-opacity="0.9"/><stop offset="1" stop-color="${t.hill[2]}"/></linearGradient>
<linearGradient id="c" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.hill[2]}" stop-opacity="0.92"/><stop offset="1" stop-color="${t.hill[2]}"/></linearGradient>
<filter id="f"><feGaussianBlur stdDeviation="6"/></filter>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.38" stop-color="#fff" stop-opacity="0"/><stop offset="0.7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.12"/></linearGradient>
</defs>
<rect width="400" height="500" fill="url(#s)"/><rect width="400" height="500" fill="url(#u)"/>
<path d="${ridges[0]}" fill="url(#a)" filter="url(#f)" opacity="0.9"/><path d="${ridges[1]}" fill="url(#b)" opacity="0.92"/><path d="${ridges[2]}" fill="url(#c)"/>
<rect width="400" height="500" fill="url(#g)"/>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/**
 * An uploaded cover as a data URL, or null. Satori decodes PNG and JPEG only,
 * so WebP covers (and any fetch failure) fall back to the generated art.
 */
export async function uploadedCoverDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !["image/png", "image/jpeg"].includes(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

const FONT_DIR = join(process.cwd(), "lib/certificate/fonts");

/** Inter Tight for display type, Atkinson Hyperlegible for body, as on the site. */
export async function ogFonts() {
  const [extra, semi, body] = await Promise.all([
    readFile(join(FONT_DIR, "InterTight-ExtraBold.ttf")),
    readFile(join(FONT_DIR, "InterTight-SemiBold.ttf")),
    readFile(join(FONT_DIR, "Atkinson-Regular.ttf")),
  ]);
  return [
    { name: "Inter Tight", data: extra, weight: 800 as const, style: "normal" as const },
    { name: "Inter Tight", data: semi, weight: 600 as const, style: "normal" as const },
    { name: "Atkinson", data: body, weight: 400 as const, style: "normal" as const },
  ];
}

/** The "JD" mark used on the app icons (placeholder until the ministry's logo arrives). */
export function Mark({ size = 64 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.24, background: INK, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: size * 0.4, letterSpacing: "-0.04em", color: CREAM, lineHeight: 1 }}>JD</div>
      <div style={{ width: size * 0.34, height: Math.max(2, size * 0.04), background: GOLD, marginTop: size * 0.07, borderRadius: 2 }} />
    </div>
  );
}
