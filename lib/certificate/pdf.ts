import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

/**
 * Certificate PDF: US Letter landscape, the same layout as
 * components/certificate/certificate.tsx (sizes there are % of width in cqw;
 * here 1cqw = 7.92pt). Fonts are static instances of Inter Tight and Atkinson
 * Hyperlegible Next (OFL, lib/certificate/fonts/LICENSES.txt), subset on
 * embed. They cover Latin, Latin Extended, Greek and Cyrillic; a name in
 * another script falls back to the HTML certificate (see `unsupported`).
 */
const W = 792;
const H = 612;
const cq = (n: number) => (n * W) / 100;

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { paper: hex("#fbfaf6"), ink: hex("#141311"), muted: hex("#5e5a52"), gold: hex("#c9a35b"), goldDeep: hex("#8a6a2e"), wax: hex("#8b2a20"), waxDark: hex("#5c1812"), waxIn: hex("#7e251c"), waxLight: hex("#e3a191"), danger: hex("#a4372b") };

const FONT_DIR = path.join(process.cwd(), "lib/certificate/fonts");
type Fonts = Record<"display" | "displaySemi" | "body" | "bodyBold", Uint8Array>;
let fontBytes: Promise<Fonts> | null = null;
function loadFonts(): Promise<Fonts> {
  fontBytes ??= Promise.all([
    readFile(path.join(FONT_DIR, "InterTight-ExtraBold.ttf")),
    readFile(path.join(FONT_DIR, "InterTight-SemiBold.ttf")),
    readFile(path.join(FONT_DIR, "Atkinson-Regular.ttf")),
    readFile(path.join(FONT_DIR, "Atkinson-Bold.ttf")),
  ]).then(([display, displaySemi, body, bodyBold]) => ({ display, displaySemi, body, bodyBold }));
  return fontBytes;
}

export type CertificatePdfInput = { number: string; recipientName: string; courseTitle: string; issuedOn: string; verifyLine: string; revoked?: boolean };

/** Characters in `text` the certificate fonts can't draw (empty = fine). */
export async function unsupported(text: string): Promise<string[]> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f = await doc.embedFont((await loadFonts()).display, { subset: true });
  const have = new Set(f.getCharacterSet());
  return [...new Set([...text].filter((ch) => !/\s/.test(ch) && !have.has(ch.codePointAt(0)!)))];
}

function centered(page: PDFPage, text: string, font: PDFFont, size: number, yTop: number, color: RGB, tracking = 0) {
  const width = font.widthOfTextAtSize(text, size) + tracking * size * Math.max(text.length - 1, 0);
  const baseline = H - yTop - font.heightAtSize(size, { descender: false });
  if (!tracking) {
    page.drawText(text, { x: (W - width) / 2, y: baseline, size, font, color });
    return;
  }
  let x = (W - width) / 2;
  for (const ch of text) {
    page.drawText(ch, { x, y: baseline, size, font, color });
    x += font.widthOfTextAtSize(ch, size) + tracking * size;
  }
}

/** Shrink to fit `maxWidth`, never below `min`. */
function fit(text: string, font: PDFFont, size: number, maxWidth: number, min: number) {
  let s = size;
  while (s > min && font.widthOfTextAtSize(text, s) > maxWidth) s -= 0.5;
  return s;
}

/** Greedy word wrap into at most `maxLines` lines. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
}

const SEAL_PATH =
  "M60 4c8 0 11 5 18 7s13-1 18 5 2 12 6 18 10 9 10 17-6 10-7 17 4 13-1 19-12 3-17 8-6 13-14 15-12-3-19-3-12 6-19 2-6-11-11-15-13-5-15-12 4-12 3-19-8-11-5-18 10-7 13-13 0-12 6-16 12 1 18-2 11-10 16-10z";

function drawSeal(page: PDFPage, cx: number, cyTop: number, size: number, font: PDFFont) {
  const s = size / 120;
  const x = cx - size / 2;
  const y = H - cyTop; // drawSvgPath's origin is the SVG's top-left, y down
  page.drawSvgPath(SEAL_PATH, { x: x + 1.5 * s, y: y - 2 * s, scale: s, color: C.waxDark, opacity: 0.35 });
  page.drawSvgPath(SEAL_PATH, { x, y, scale: s, color: C.wax });
  const c = { x: cx, y: y - 60 * s };
  page.drawCircle({ ...c, size: 36 * s, color: C.waxIn, borderColor: C.waxDark, borderWidth: 2 * s, borderOpacity: 0.6 });
  page.drawCircle({ ...c, size: 31 * s, borderColor: C.waxLight, borderWidth: 0.8 * s, borderOpacity: 0.4, borderDashArray: [1.5 * s, 3 * s] });
  const label = "JD";
  const fs = 27 * s;
  const tw = font.widthOfTextAtSize(label, fs);
  page.drawText(label, { x: cx - tw / 2 + 0.6 * s, y: c.y - 9 * s - 0.6 * s, size: fs, font, color: C.waxDark, opacity: 0.6 });
  page.drawText(label, { x: cx - tw / 2, y: c.y - 9 * s, size: fs, font, color: C.waxLight, opacity: 0.6 });
}

export async function certificatePdf(input: CertificatePdfInput): Promise<Uint8Array> {
  const bytes = await loadFonts();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [display, displaySemi, body, bodyBold] = await Promise.all([
    doc.embedFont(bytes.display), // Inter Tight: pdf-lib's subsetter drops glyphs from it, so embed whole
    doc.embedFont(bytes.displaySemi),
    doc.embedFont(bytes.body, { subset: true }),
    doc.embedFont(bytes.bodyBold, { subset: true }),
  ]);
  doc.setTitle(`Certificate of Completion — ${input.courseTitle}`);
  doc.setAuthor("Joshua David Academy");
  doc.setSubject(`${input.recipientName} · ${input.number}`);
  doc.setCreator("Joshua David Academy");
  doc.setProducer("Joshua David Academy");

  const page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.paper });
  const b1 = cq(2.6);
  page.drawRectangle({ x: b1, y: b1, width: W - 2 * b1, height: H - 2 * b1, borderColor: C.gold, borderWidth: cq(0.35) });
  const b2 = cq(3.5);
  page.drawRectangle({ x: b2, y: b2, width: W - 2 * b2, height: H - 2 * b2, borderColor: C.gold, borderWidth: cq(0.12), borderOpacity: 0.7 });

  let y = cq(8.4);
  centered(page, "JOSHUA DAVID ACADEMY", display, cq(1.45), y, C.goldDeep, 0.42);
  y += cq(1.45) * 1.2 + cq(2.6);
  centered(page, "Certificate of Completion", display, cq(4.6), y, C.ink);
  y += cq(4.6);
  const headerEnd = y;

  // Footer geometry first, so the middle block can be centred between them.
  const sealSize = cq(14);
  const rowBottom = H - cq(6.2); // distance from top
  const sealTop = rowBottom - sealSize;

  const nameSize = fit(input.recipientName, display, cq(5.2), cq(80), cq(2.4));
  const nameLines = wrap(input.recipientName, display, nameSize, cq(80), 2);
  const titleLines = wrap(input.courseTitle, displaySemi, cq(2.9), cq(70), 2);
  const middle =
    cq(1.75) * 1.4 + cq(1.3) + nameLines.length * nameSize * 1.05 + cq(1.6) + cq(0.18) + cq(2) + cq(1.75) * 1.4 + cq(1) + titleLines.length * cq(2.9) * 1.15;
  y = headerEnd + Math.max(cq(3), (sealTop - headerEnd - middle) / 2 - cq(0.5));

  centered(page, "This certifies that", body, cq(1.75), y, C.muted);
  y += cq(1.75) * 1.4 + cq(1.3);
  for (const line of nameLines) {
    centered(page, line, display, nameSize, y, C.ink);
    y += nameSize * 1.05;
  }
  y += cq(1.6);
  page.drawRectangle({ x: (W - cq(34)) / 2, y: H - y - cq(0.18), width: cq(34), height: cq(0.18), color: C.gold });
  y += cq(0.18) + cq(2);
  centered(page, "has completed the course", body, cq(1.75), y, C.muted);
  y += cq(1.75) * 1.4 + cq(1);
  for (const line of titleLines) {
    centered(page, line, displaySemi, cq(2.9), y, C.ink);
    y += cq(2.9) * 1.15;
  }

  // Footer row: date · seal · number
  const small = cq(1.25);
  const left = cq(10);
  const right = W - cq(10);
  const line2Top = rowBottom - small * 1.35;
  const line1Top = line2Top - small * 1.4;
  const drawAt = (t: string, f: PDFFont, top: number, align: "left" | "right", color: RGB) => {
    const w = f.widthOfTextAtSize(t, small);
    page.drawText(t, { x: align === "left" ? left : right - w, y: H - top - f.heightAtSize(small, { descender: false }), size: small, font: f, color });
  };
  drawAt(input.issuedOn, bodyBold, line1Top, "left", C.ink);
  drawAt("Date issued", body, line2Top, "left", C.muted);
  drawAt(input.number, bodyBold, line1Top, "right", C.ink);
  drawAt(input.verifyLine, body, line2Top, "right", C.muted);
  drawSeal(page, W / 2, sealTop, sealSize, display);

  if (input.revoked) {
    const t = "REVOKED";
    const size = cq(6);
    const w = display.widthOfTextAtSize(t, size);
    page.drawText(t, { x: W / 2 - w / 2, y: H / 2 - size / 3, size, font: display, color: C.danger, opacity: 0.85 });
  }
  return doc.save();
}
