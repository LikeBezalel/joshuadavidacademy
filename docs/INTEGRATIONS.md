# Integrations — verified facts

Each third-party behaviour the code relies on, checked against the provider's
official documentation on the date shown. **Verified** = read in current docs.
**Live-tested** = exercised against the real service (needs accounts/keys;
pending until the ministry's accounts exist). Anything not verified is marked
**assumption** and must be checked before launch.

## Bunny Stream (verified 2026-12-03)

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Embed URL | `https://player.mediadelivery.net/embed/{libraryId}/{videoId}` (the older `iframe.mediadelivery.net` host is not used in current docs) | `lib/bunny.ts` `signEmbedUrl` | Verified |
| Embed token | `token = SHA256_HEX(token_security_key + video_id + expires)`, `expires` = UNIX **seconds**; query params `token`, `expires`. The token key is the **Token authentication key** on the library's Security page (labelled "API key" but different from the library API key). Sign on the server only. | `signEmbedUrl` | Verified |
| Embed params | `autoplay` (default **true** — we pass `false`), `preload`, `t` (start time, seconds), `captions`, `rememberPosition` (we pass `false`: our DB owns position), `rememberSettings` | lesson player | Verified |
| Player events | Iframe speaks **player.js**. Events: `ready`, `play`, `pause`, `ended`, `seeked`, `timeupdate` `{seconds, duration}`, `progress`, `playbackratechange`, `error`. Methods: `play`, `pause`, `getCurrentTime`, `setCurrentTime`, `getDuration`, `setPlaybackRate` (npm build: `player.send({method:"setPlaybackRate", value})`). npm package `player.js` 0.1.0, no types. player.js never removes its window `message` listener — the docs' React component captures it via `playerjs.addEvent` and removes it on cleanup; we do the same. | `components/lesson/bunny-player.tsx` | Verified |
| Create video | `POST https://video.bunnycdn.com/library/{libraryId}/videos`, header `AccessKey: <library API key>`, JSON `{title, collectionId?, thumbnailTime?}` → video object with `guid` | admin upload | Verified |
| TUS upload | Endpoint `https://video.bunnycdn.com/tusupload`. Headers `AuthorizationSignature`, `AuthorizationExpire` (UNIX s), `LibraryId`, `VideoId`. Signature `SHA256_HEX(library_id + api_key + expiration + video_id)`, server-side. Metadata `filetype` (required), `title` (required). 401 = signature/header mismatch; 400 = expired or bad LibraryId. Docs warn to put the create+sign route behind auth and check the caller owns the video ID before re-signing. | `lib/bunny.ts` `signTusUpload`, admin upload action | Verified |
| Get video | `GET /library/{libraryId}/videos/{videoId}` → `length` (int, seconds), `status`, `encodeProgress`, `availableResolutions`, `hasMP4Fallback`, `thumbnailFileName`. **`status` here is VideoModelStatus, a different enum from webhooks:** 0 Created, 1 Uploaded, 2 Processing, 3 Transcoding, **4 Finished**, 5 Error, 6 UploadFailed, 7 JitSegmenting, 8 JitPlaylistsCreated. | webhook handler, admin "Check status" (`statusFromVideo`) | Verified |
| Delete video | `DELETE /library/{libraryId}/videos/{videoId}` | replacing a lesson video | Verified |
| Webhook payload | POST JSON `{IsLiveStreamWebhook, VideoLibraryId, VideoGuid, Status, EventId, Timestamp, Reason?}`. Switch on numeric `Status`: 0 Queued, 1 Processing, 2 Encoding, **3 Finished**, **4 Resolution finished (first one = playable)**, **5 Failed**, 6–8 presigned upload started/finished/failed, 9–13 AI features, 32 VideoDeleted, 33 SmartGenerationFailed. | `app/api/webhooks/bunny/route.ts` | Verified |
| Webhook delivery | Retries on network error/timeout/408/429/5xx at 30 s, 2 m, 10 m, 30 m, 1 h, 2 h; other 4xx not retried. Same body (same `EventId`/`Timestamp`) on retries. **Deliveries can arrive out of order — order by `Timestamp`.** Respond 2xx quickly. | webhook handler (ignores events older than `lesson_media.video_event_at`) | Verified |
| Webhook signature | Headers `X-BunnyStream-Signature-Version: v1`, `X-BunnyStream-Signature-Algorithm: hmac-sha256`, `X-BunnyStream-Signature: <lowercase hex>`. `HMAC-SHA256(raw body, library Read-Only API key)`; constant-time compare; never re-serialize the body. | `verifyBunnyWebhook` | Verified |
| MP4 fallback | `https://{pull_zone}.b-cdn.net/{videoId}/play_{height}p.mp4`; only for videos uploaded after enabling; 403s when token auth / direct-URL protection is on, "common on Apple devices". | — | Verified → **video-based listening fallback not built** (Q3: only if reliable without new infrastructure; it is not) |

Sources: bunny.net/docs/stream/token-authentication, /stream/embedding,
/stream/playback-api, /stream/player/react, /stream/player/signed-embeds,
/stream/tus-resumable-uploads, /stream/http-api, /stream/webhooks,
/stream/mp4-downloads, /api-reference/stream/manage-videos/{get,create,delete}-video.

**Bunny library settings to apply at setup** (ministry account): enable
Embed view token authentication; set Allowed referrers to the site domains;
disable "Direct URL file access"/MP4 fallback (not used); set the webhook URL
to `https://<site>/api/webhooks/bunny`; Player tab: autoplay off.

## Supabase Storage uploads (verified 2026-12-03)

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Standard vs resumable | Standard uploads work up to 5 GB but TUS resumable is recommended above 6 MB. | audio (≤500 MB) and PDFs (≤50 MB) use TUS; covers (≤10 MB) use `uploadToSignedUrl` | Verified |
| TUS settings | `chunkSize` must be exactly 6 MB; metadata `bucketName`, `objectName`, `contentType`, `cacheControl`; upload URLs valid up to 24 h; use the direct `<ref>.storage.supabase.co` host for large files in production. | `lib/upload-client.ts` | Verified |
| Presigned resumable | Server calls `createSignedUploadUrl(path)`; browser sends the token in `x-signature` (plus `apikey`) to `<project>/storage/v1/upload/resumable/sign` (official signed-Uppy example). No user JWT or secret key reaches the browser. | `app/admin/lessons/actions.ts` `signedStorageUpload` | Verified + **live-tested on local stack**: 13 MB file in 6 MB chunks; the token was rejected (400) for any other object path |
| Revocation | Individual signed URLs can't be revoked; rotating the URL signing key revokes all. | — | Verified |

Sources: supabase.com/docs/guides/storage/uploads/resumable-uploads,
/standard-uploads; github.com/supabase/supabase examples/storage/resumable-upload-signed-uppy.
