import "server-only";
import { cache } from "react";
import type { CoverTheme } from "@/components/course/course-art";
import { createClient } from "@/lib/supabase/server";
import { coverUrl } from "@/lib/storage";

export type SalesCourse = {
  id: string; slug: string; title: string; subtitle: string | null; description: string | null;
  theme: CoverTheme; imageUrl: string | null; priceCents: number; currency: string; status: string;
  lessons: { id: string; title: string; description: string | null; durationSeconds: number | null; isFreePreview: boolean }[];
};

/** Public course page data (RLS: published courses and their published lesson outline). */
export const getSalesCourse = cache(async (slug: string): Promise<SalesCourse | null> => {
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("courses")
    .select("id, slug, title, subtitle, description, cover_theme, cover_image_path, price_cents, currency, status, lessons(id, title, description, duration_seconds, is_free_preview, published, position)")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!c) return null;
  return {
    id: c.id, slug: c.slug, title: c.title, subtitle: c.subtitle, description: c.description,
    theme: c.cover_theme as CoverTheme, imageUrl: coverUrl(c.cover_image_path), priceCents: c.price_cents, currency: c.currency, status: c.status,
    lessons: (c.lessons ?? []).filter((l) => l.published).sort((a, b) => a.position - b.position)
      .map((l) => ({ id: l.id, title: l.title, description: l.description, durationSeconds: l.duration_seconds, isFreePreview: l.is_free_preview })),
  };
});
