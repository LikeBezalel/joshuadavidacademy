import { ImageResponse } from "next/og";
import { landscapeDataUrl, Mark, ogFonts, OG_SIZE, CREAM, GOLD_DEEP, INK, MUTED } from "@/lib/og/share-card";

export const alt = "Joshua David Academy: modern study, timeless truth.";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Site-wide share image, used by every page that doesn't set its own. */
export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: CREAM, position: "relative" }}>
        <img src={landscapeDataUrl("joshua-david-academy", "gold")} width={520} height={650} style={{ position: "absolute", right: -40, top: -10, width: 520, height: 650, objectFit: "cover" }} alt="" />
        <div style={{ position: "absolute", left: 720, top: 0, width: 160, height: 630, display: "flex", background: `linear-gradient(90deg, ${CREAM}, rgba(243,240,232,0))` }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", width: 800, height: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <Mark size={64} />
            <div style={{ fontFamily: "Inter Tight", fontWeight: 600, fontSize: 26, letterSpacing: "0.14em", color: GOLD_DEEP, textTransform: "uppercase" }}>Joshua David Academy</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Inter Tight", fontWeight: 800, fontSize: 92, lineHeight: 0.98, letterSpacing: "-0.04em", color: INK }}>
            <div>Modern study.</div>
            <div>Timeless truth.</div>
          </div>
          <div style={{ fontFamily: "Atkinson", fontSize: 28, color: MUTED }}>Self-paced Bible teaching courses</div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
