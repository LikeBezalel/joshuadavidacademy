import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin } from "@/lib/same-origin";
import { createClient } from "@/lib/supabase/server";

const Body = z.object({
  lessonId: z.uuid(),
  seconds: z.number().int().min(0).max(24 * 3600).optional(),
  complete: z.boolean().optional(),
});

/**
 * Saves watch/listen position (and manual completion) as the signed-in
 * student. JSON-only + same-origin check (no cross-site form posts). Called
 * with fetch keepalive so a position survives closing the tab. The database
 * functions enforce access, clamp positions and decide 90% completion.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403 });
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ ok: false }, { status: 415 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const { lessonId, seconds, complete } = parsed.data;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ ok: false }, { status: 401 });

  const { data, error } =
    typeof complete === "boolean"
      ? await supabase.rpc("set_lesson_complete", { p_lesson: lessonId, p_complete: complete })
      : await supabase.rpc("save_lesson_progress", { p_lesson: lessonId, p_position_seconds: seconds ?? 0 });
  if (error) return NextResponse.json({ ok: false }, { status: error.code === "42501" ? 403 : 500 });
  return NextResponse.json({ ok: true, completed: !!data?.completed_at });
}
