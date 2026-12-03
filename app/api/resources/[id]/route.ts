import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Lesson downloads. Reading the row through RLS IS the access check
 * ("lesson_resources: with access" → can_view_lesson). Only then is a
 * 10-minute signed URL issued for the private bucket.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(request.nextUrl.pathname)}`, request.url));
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const { data: res } = await supabase.from("lesson_resources").select("storage_path, title").eq("id", id).maybeSingle();
  if (!res) return new NextResponse("Not found", { status: 404 });
  const filename = `${res.title.replace(/[^\w\s.-]/g, "").trim() || "notes"}.pdf`;
  const { data } = await adminClient().storage.from("lesson-files").createSignedUrl(res.storage_path, 600, { download: filename });
  if (!data?.signedUrl) return new NextResponse("Unavailable", { status: 503 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
