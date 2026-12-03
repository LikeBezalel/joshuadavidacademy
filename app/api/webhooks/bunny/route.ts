import { NextResponse, type NextRequest } from "next/server";
import { getVideo, statusFromWebhook, verifyBunnyWebhook, type BunnyWebhook } from "@/lib/bunny";
import { optional } from "@/lib/env";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Bunny Stream video status webhook (docs: bunny.net/docs/stream/webhooks).
 * - Verifies the v1 HMAC over the raw body before parsing.
 * - Ignores other libraries, unknown videos and events older than the last
 *   one applied (deliveries can be retried and arrive out of order).
 * - On "playable"/"finished", stores the duration from the Get Video API.
 * Returns 2xx for anything it deliberately ignores so Bunny doesn't retry.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!optional("BUNNY_STREAM_READONLY_API_KEY") || !verifyBunnyWebhook(raw, request.headers)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let event: BunnyWebhook;
  try {
    event = JSON.parse(raw) as BunnyWebhook;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (event.IsLiveStreamWebhook || String(event.VideoLibraryId) !== optional("BUNNY_STREAM_LIBRARY_ID")) {
    return NextResponse.json({ ok: true, ignored: "library" });
  }
  const next = statusFromWebhook(event.Status);
  if (!next) return NextResponse.json({ ok: true, ignored: "status" });

  const db = adminClient();
  const { data: media } = await db.from("lesson_media").select("lesson_id, video_event_at, video_status").eq("bunny_video_id", event.VideoGuid).maybeSingle();
  if (!media) return NextResponse.json({ ok: true, ignored: "unknown_video" });

  const at = event.Timestamp ? new Date(event.Timestamp) : new Date();
  if (media.video_event_at && at <= new Date(media.video_event_at)) {
    return NextResponse.json({ ok: true, ignored: "stale" });
  }

  const update: { video_event_at: string; video_status: "processing" | "ready" | "failed" | "none"; video_error: string | null; bunny_video_id?: null } = {
    video_event_at: at.toISOString(),
    video_status: next === "deleted" ? "none" : next,
    video_error: next === "failed" ? "Bunny could not encode this video. Upload it again." : null,
  };
  if (next === "deleted") update.bunny_video_id = null;

  // Optimistic concurrency: only apply if no newer event landed meanwhile.
  let q = db.from("lesson_media").update(update).eq("lesson_id", media.lesson_id);
  q = media.video_event_at ? q.lt("video_event_at", at.toISOString()) : q.is("video_event_at", null);
  const { error } = await q;
  if (error) return NextResponse.json({ ok: false }, { status: 500 }); // Bunny retries 5xx

  if (next === "ready") {
    try {
      const video = await getVideo(event.VideoGuid);
      if (video.length > 0) await db.from("lessons").update({ duration_seconds: video.length }).eq("id", media.lesson_id);
    } catch {
      // Duration is filled on a later event or the admin "refresh" action.
    }
  }
  return NextResponse.json({ ok: true });
}
