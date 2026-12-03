/**
 * Suggests a signature background colour from cover artwork (browser only).
 * Near-white and near-black pixels are ignored, so a mostly white cover with
 * maroon lettering suggests the maroon, not white. The result is kept dark
 * enough for cream text to read on it.
 */
export async function suggestColor(src: string): Promise<string | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const w = 60;
  const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null; // tainted canvas (no CORS)
  }
  // Bucket by hue (12) x lightness (4); weight by saturation so colour beats grey.
  const buckets = new Map<number, { n: number; r: number; g: number; b: number; weight: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    if (a < 200) continue;
    const { h: hue, s, l } = hsl(r, g, b);
    if (l > 0.9 || l < 0.06) continue;
    const key = Math.floor(hue / 30) * 4 + Math.min(3, Math.floor(l * 4));
    const cur = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0, weight: 0 };
    cur.n += 1;
    cur.r += r;
    cur.g += g;
    cur.b += b;
    cur.weight += 0.25 + s;
    buckets.set(key, cur);
  }
  const best = [...buckets.values()].sort((x, y) => y.weight - x.weight)[0];
  if (!best) return null;
  const { h: hue, s, l } = hsl(best.r / best.n, best.g / best.n, best.b / best.n);
  // Deep enough for cream text (lightness 0.16-0.34), never fully grey.
  return toHex(hue, Math.max(0.18, Math.min(0.75, s)), Math.max(0.16, Math.min(0.34, l)));
}

function hsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { h, s, l };
}

function toHex(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
}
