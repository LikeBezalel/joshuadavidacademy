import type { CoverTheme } from "@/components/course/course-art";

/** Same values as the .cover-* themes in app/globals.css (for places CSS variables can't reach). */
export const THEME_COLORS: Record<CoverTheme, { sky: [string, string, string]; hill: [string, string, string]; inkOn: string }> = {
  gold: { sky: ["#f6efdf", "#e7c98d", "#c58a3a"], hill: ["#d8a24d", "#a8722e", "#6b4a22"], inkOn: "#1d160c" },
  rose: { sky: ["#f3e6de", "#d9a98f", "#9a6a55"], hill: ["#c08770", "#8d5a47", "#573629"], inkOn: "#1f120d" },
  sage: { sky: ["#eef0e4", "#c9cfae", "#8c9472"], hill: ["#a9b38c", "#6f7a55", "#46503a"], inkOn: "#151a10" },
  olive: { sky: ["#f1eedc", "#d4cc95", "#8d8a4b"], hill: ["#9fa064", "#6a6d3c", "#3f4325"], inkOn: "#16170c" },
  dusk: { sky: ["#ece4e6", "#c7aeb3", "#6f5a67"], hill: ["#8e7480", "#5d4855", "#332631"], inkOn: "#fbfaf6" },
};

export const HEX = /^#[0-9a-f]{6}$/;

/** A course's signature background: the chosen colour, else its cover theme's mid hill tone. */
export function courseColor(brand: string | null | undefined, theme: CoverTheme) {
  return brand && HEX.test(brand) ? brand : THEME_COLORS[theme]?.hill[1] ?? THEME_COLORS.gold.hill[1];
}

function channel(v: number) {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of #rrggbb. */
export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

const CREAM = "#f3f0e8";
const INK = "#141311";

/** Text colours for content placed on a course colour: whichever of cream or ink reads better. */
export function onColor(bg: string) {
  const light = contrast(CREAM, bg) >= contrast(INK, bg);
  return light
    ? { text: CREAM, muted: "rgb(243 240 232 / 0.74)", line: "rgb(243 240 232 / 0.4)", chip: "rgb(0 0 0 / 0.22)", solidBg: CREAM, solidText: bg, dark: true }
    : { text: INK, muted: "rgb(20 19 17 / 0.68)", line: "rgb(20 19 17 / 0.3)", chip: "rgb(255 255 255 / 0.4)", solidBg: INK, solidText: CREAM, dark: false };
}

/**
 * The same colour in oklab() notation. Browsers blend oklab colours in Oklab,
 * so a cream-to-maroon transition passes through warm tones, not muddy grey
 * (hex colours are blended in sRGB). Accepts #rrggbb and rgb(r g b / a).
 */
export function toOklab(color: string) {
  let rgb: number[];
  let alpha = 1;
  if (HEX.test(color)) {
    const n = parseInt(color.slice(1), 16);
    rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  } else {
    const m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[/,]\s*([\d.]+))?\s*\)/.exec(color);
    if (!m) return color;
    rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
    alpha = m[4] ? Number(m[4]) : 1;
  }
  const [r, g, b] = rgb.map(channel) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return `oklab(${(L * 100).toFixed(2)}% ${A.toFixed(4)} ${B.toFixed(4)} / ${alpha})`;
}
