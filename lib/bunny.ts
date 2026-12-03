import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { optional, required } from "@/lib/env";

/**
 * Bunny Stream helpers. Every formula here is from Bunny's current docs; see
 * docs/INTEGRATIONS.md. Keys never leave the server.
 */
const API = "https://video.bunnycdn.com";
const PLAYER = "https://player.mediadelivery.net";

export function bunnyConfigured(): boolean {
  return !!(optional("BUNNY_STREAM_LIBRARY_ID") && optional("BUNNY_STREAM_API_KEY") && optional("BUNNY_STREAM_TOKEN_AUTH_KEY"));
}

const sha256Hex = (s: string) => createHash("sha256").update(s).digest("hex");

/** Embed view token auth: SHA256_HEX(token_key + video_id + expires), expires in UNIX seconds. */
export function signEmbedUrl(
  videoId: string,
  opts: { ttlSeconds?: number; startAt?: number; now?: number } = {},
): { src: string; expires: number } {
  const libraryId = required("BUNNY_STREAM_LIBRARY_ID");
  const key = required("BUNNY_STREAM_TOKEN_AUTH_KEY");
  const expires = Math.floor((opts.now ?? Date.now()) / 1000) + (opts.ttlSeconds ?? 4 * 60 * 60);
  const params = new URLSearchParams({
    token: sha256Hex(`${key}${videoId}${expires}`),
    expires: String(expires),
    autoplay: "false",
    preload: "true",
    rememberPosition: "false", // our database owns the position
  });
  if (opts.startAt && opts.startAt > 5) params.set("t", String(Math.floor(opts.startAt)));
  return { src: `${PLAYER}/embed/${libraryId}/${videoId}?${params}`, expires };
}

type BunnyVideo = { guid: string; title: string; length: number; status: number; encodeProgress: number };

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { AccessKey: required("BUNNY_STREAM_API_KEY"), accept: "application/json", "content-type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`bunny_${res.status}`);
  return (await res.json()) as T;
}

export async function createVideo(title: string): Promise<string> {
  const v = await api<BunnyVideo>(`/library/${required("BUNNY_STREAM_LIBRARY_ID")}/videos`, {
    method: "POST",
    body: JSON.stringify({ title: title.slice(0, 200) }),
  });
  return v.guid;
}

export async function getVideo(videoId: string): Promise<BunnyVideo> {
  return api<BunnyVideo>(`/library/${required("BUNNY_STREAM_LIBRARY_ID")}/videos/${encodeURIComponent(videoId)}`);
}

export async function deleteVideo(videoId: string): Promise<void> {
  await api(`/library/${required("BUNNY_STREAM_LIBRARY_ID")}/videos/${encodeURIComponent(videoId)}`, { method: "DELETE" });
}

/** TUS presign: SHA256_HEX(library_id + api_key + expiration + video_id). Admin-only callers. */
export function signTusUpload(videoId: string, ttlSeconds = 6 * 60 * 60) {
  const libraryId = required("BUNNY_STREAM_LIBRARY_ID");
  const expire = Math.floor(Date.now() / 1000) + ttlSeconds;
  return {
    endpoint: `${API}/tusupload`,
    headers: {
      AuthorizationSignature: sha256Hex(`${libraryId}${required("BUNNY_STREAM_API_KEY")}${expire}${videoId}`),
      AuthorizationExpire: String(expire),
      LibraryId: libraryId,
      VideoId: videoId,
    },
  };
}

/** Webhook v1: lowercase hex HMAC-SHA256(raw body, library Read-Only API key). */
export function verifyBunnyWebhook(rawBody: string, headers: Headers, secret = required("BUNNY_STREAM_READONLY_API_KEY")): boolean {
  if (headers.get("x-bunnystream-signature-version") !== "v1") return false;
  if (headers.get("x-bunnystream-signature-algorithm") !== "hmac-sha256") return false;
  const given = headers.get("x-bunnystream-signature") ?? "";
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  if (given.length !== expected.length || !/^[0-9a-f]+$/.test(given)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

export type BunnyWebhook = {
  VideoLibraryId: number;
  VideoGuid: string;
  Status: number;
  EventId?: string;
  Timestamp?: string;
  IsLiveStreamWebhook?: boolean;
};

/** Map a webhook Status to our video_status; null = event doesn't change it. */
/**
 * GET video `status` (VideoModelStatus) — a DIFFERENT enum from webhooks:
 * 0 Created, 1 Uploaded, 2 Processing, 3 Transcoding, 4 Finished, 5 Error,
 * 6 UploadFailed, 7 JitSegmenting, 8 JitPlaylistsCreated.
 */
export function statusFromVideo(status: number): "uploading" | "processing" | "ready" | "failed" {
  if (status === 4) return "ready";
  if (status === 5 || status === 6) return "failed";
  if (status === 0) return "uploading";
  return "processing";
}

export function statusFromWebhook(status: number): "processing" | "ready" | "failed" | "deleted" | null {
  switch (status) {
    case 0: case 1: case 2: case 6: case 7: return "processing";
    case 3: case 4: return "ready"; // 4 = first resolution finished: playable
    case 5: case 8: return "failed";
    case 32: return "deleted";
    default: return null; // captions, AI features, etc.
  }
}
