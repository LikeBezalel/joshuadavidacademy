import { ImageResponse } from "next/og";
import { formatRuntime } from "@/lib/data/catalog";
import { getSalesCourse } from "@/lib/data/course-page";
import { plural } from "@/lib/format";
import { coverInk, landscapeDataUrl, Mark, ogFonts, OG_SIZE, themeOf, uploadedCoverDataUrl, CREAM, GOLD_DEEP, INK, MUTED } from "@/lib/og/share-card";

export const alt = "Course from Joshua David Academy";
export const size = OG_SIZE;
export const contentType = "image/png";

/**
 * Per-course share image: the course "book" (uploaded cover, or its generated
 * landscape) beside the title and lesson count. Unpublished or unknown slugs
 * get a plain academy card rather than an error, so nothing leaks either way.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const course = await getSalesCourse((await params).slug);
  const fonts = await ogFonts();
  if (!course) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 28, background: CREAM }}>
          <Mark size={96} />
          <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: 64, letterSpacing: "-0.04em", color: INK }}>Joshua David Academy</div>
        </div>
      ),
      { ...size, fonts },
    );
  }

  const theme = themeOf(course.theme);
  const uploaded = await uploadedCoverDataUrl(course.imageUrl);
  const seconds = course.lessons.reduce((s, l) => s + (l.durationSeconds ?? 0), 0);
  const facts = [plural(course.lessons.length, "lesson"), seconds > 0 ? formatRuntime(seconds) : null].filter(Boolean).join(" · ");
  const long = course.title.length > 42;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: CREAM, padding: "0 72px", gap: 64 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: 502, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <Mark size={56} />
            <div style={{ fontFamily: "Inter Tight", fontWeight: 600, fontSize: 22, letterSpacing: "0.14em", color: GOLD_DEEP, textTransform: "uppercase" }}>Joshua David Academy</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Inter Tight", fontWeight: 800, fontSize: long ? 60 : 76, lineHeight: 1, letterSpacing: "-0.03em", color: INK, lineClamp: 3, display: "block" }}>{course.title}</div>
            {course.subtitle && (
              <div style={{ fontFamily: "Atkinson", fontSize: 28, lineHeight: 1.3, color: MUTED, marginTop: 20, lineClamp: 2, display: "block" }}>{course.subtitle}</div>
            )}
          </div>
          <div style={{ fontFamily: "Inter Tight", fontWeight: 600, fontSize: 26, color: INK }}>{facts}</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: 372, height: 466, borderRadius: 10, overflow: "hidden", boxShadow: "0 30px 50px -20px rgba(20,19,17,0.45), 0 2px 6px rgba(20,19,17,0.2)" }}>
          <img src={uploaded ?? landscapeDataUrl(course.slug, theme)} width={372} height={466} style={{ width: 372, height: 466, objectFit: "cover" }} alt="" />
          {!uploaded && (
            <div style={{ position: "absolute", left: 34, right: 34, top: 40, fontFamily: "Inter Tight", fontWeight: 800, fontSize: long ? 36 : 44, lineHeight: 0.98, letterSpacing: "-0.025em", color: coverInk(theme), display: "block", lineClamp: 4 }}>{course.title}</div>
          )}
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 14, display: "flex", background: "linear-gradient(90deg, rgba(0,0,0,0.22), rgba(0,0,0,0))" }} />
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
