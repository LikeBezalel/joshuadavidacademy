import "server-only";
import { cache } from "react";
import type { CoverTheme } from "@/components/course/course-art";
import { createClient } from "@/lib/supabase/server";
import { courseColor } from "@/lib/course-identity";
import { coverUrl } from "@/lib/storage";

export type CatalogCourse = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  theme: CoverTheme;
  imageUrl: string | null;
  priceCents: number;
  currency: string;
  isFeatured: boolean;
  lessonCount: number;
  totalSeconds: number;
  /** Signature background colour (always set: the chosen colour or the theme's). */
  color: string;
  spineUrl: string | null;
  backUrl: string | null;
  /** First published free-preview lesson, if any. */
  previewLessonId: string | null;
};

/** Published courses (RLS: anyone may read published courses and their published lessons). */
export const getCatalog = cache(async (): Promise<CatalogCourse[]> => {
  const supabase = await createClient();
  const { data: courses } = await supabase
    .from("courses")
    .select("id, slug, title, subtitle, description, cover_theme, cover_image_path, price_cents, currency, is_featured, sort_order, brand_color, cover_spine_path, cover_back_path, lessons(id, duration_seconds, published, is_free_preview, position)")
    .eq("status", "published")
    .order("sort_order")
    .order("published_at", { ascending: false });
  return (courses ?? []).map((c) => {
    const ls = (c.lessons ?? []).filter((l) => l.published).sort((a, b) => a.position - b.position);
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      description: c.description,
      theme: c.cover_theme as CoverTheme,
      imageUrl: coverUrl(c.cover_image_path),
      priceCents: c.price_cents,
      currency: c.currency,
      isFeatured: c.is_featured,
      lessonCount: ls.length,
      totalSeconds: ls.reduce((s, l) => s + (l.duration_seconds ?? 0), 0),
      color: courseColor(c.brand_color, c.cover_theme as CoverTheme),
      spineUrl: coverUrl(c.cover_spine_path),
      backUrl: coverUrl(c.cover_back_path),
      previewLessonId: ls.find((l) => l.is_free_preview)?.id ?? null,
    };
  });
});

export function formatPrice(cents: number, currency = "usd") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}

export function formatRuntime(seconds: number) {
  if (!seconds) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}
