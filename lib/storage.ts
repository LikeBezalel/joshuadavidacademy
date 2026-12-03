import { publicEnv } from "@/lib/env";

/** Public URL for a cover in the public `covers` bucket (Decision 3). */
export function coverUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/covers/${path.split("/").map(encodeURIComponent).join("/")}`;
}
