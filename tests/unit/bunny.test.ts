import { createHash, createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeEach(() => {
  process.env.BUNNY_STREAM_LIBRARY_ID = "759";
  process.env.BUNNY_STREAM_API_KEY = "lib-api-key";
  process.env.BUNNY_STREAM_TOKEN_AUTH_KEY = "4742a81b-bf15-42fe-8b1c-8fcb9024c550";
  process.env.BUNNY_STREAM_READONLY_API_KEY = "readonly-key";
});

describe("bunny", () => {
  it("signs embed URLs as SHA256_HEX(key + videoId + expires) on player.mediadelivery.net", async () => {
    const { signEmbedUrl } = await import("@/lib/bunny");
    const vid = "32d140e2-e4f4-4eec-9d53-20371e9be607";
    const { src, expires } = signEmbedUrl(vid, { ttlSeconds: 60, now: 1623440142000, startAt: 754 });
    expect(expires).toBe(1623440202);
    const url = new URL(src);
    expect(url.origin + url.pathname).toBe(`https://player.mediadelivery.net/embed/759/${vid}`);
    // Docs example inputs: SHA256("4742a81b-…" + "32d140e2-…" + 1623440202)
    expect(url.searchParams.get("token")).toBe(createHash("sha256").update(`4742a81b-bf15-42fe-8b1c-8fcb9024c550${vid}1623440202`).digest("hex"));
    expect(url.searchParams.get("expires")).toBe("1623440202");
    expect(url.searchParams.get("autoplay")).toBe("false");
    expect(url.searchParams.get("rememberPosition")).toBe("false");
    expect(url.searchParams.get("t")).toBe("754");
  });

  it("presigns TUS as SHA256_HEX(library + apiKey + expire + videoId)", async () => {
    const { signTusUpload } = await import("@/lib/bunny");
    const s = signTusUpload("vid-1", 100);
    const expire = s.headers.AuthorizationExpire;
    expect(s.endpoint).toBe("https://video.bunnycdn.com/tusupload");
    expect(s.headers.AuthorizationSignature).toBe(createHash("sha256").update(`759lib-api-key${expire}vid-1`).digest("hex"));
    expect(s.headers).toMatchObject({ LibraryId: "759", VideoId: "vid-1" });
  });

  it("verifies v1 webhook HMACs over the raw body and rejects anything else", async () => {
    const { verifyBunnyWebhook } = await import("@/lib/bunny");
    const body = '{"VideoLibraryId":759,"VideoGuid":"abc","Status":3}';
    const sig = createHmac("sha256", "readonly-key").update(body).digest("hex");
    const h = (o: Record<string, string>) => new Headers({ "x-bunnystream-signature-version": "v1", "x-bunnystream-signature-algorithm": "hmac-sha256", ...o });
    expect(verifyBunnyWebhook(body, h({ "x-bunnystream-signature": sig }))).toBe(true);
    expect(verifyBunnyWebhook(body + " ", h({ "x-bunnystream-signature": sig }))).toBe(false);
    expect(verifyBunnyWebhook(body, h({ "x-bunnystream-signature": sig.toUpperCase() }))).toBe(false);
    expect(verifyBunnyWebhook(body, h({ "x-bunnystream-signature": sig, "x-bunnystream-signature-version": "v2" }))).toBe(false);
    expect(verifyBunnyWebhook(body, h({}))).toBe(false);
  });

  it("maps webhook statuses", async () => {
    const { statusFromWebhook } = await import("@/lib/bunny");
    expect([0, 1, 2, 3, 4, 5, 7, 8, 9, 32].map(statusFromWebhook)).toEqual(["processing", "processing", "processing", "ready", "ready", "failed", "processing", "failed", null, "deleted"]);
  });
});

describe("statusFromVideo (GET video enum, not the webhook enum)", () => {
  it("maps Finished=4 to ready and errors to failed", async () => {
    const { statusFromVideo } = await import("@/lib/bunny");
    expect(statusFromVideo(4)).toBe("ready");
    expect(statusFromVideo(3)).toBe("processing"); // Transcoding — webhook 3 would be Finished
    expect(statusFromVideo(5)).toBe("failed");
    expect(statusFromVideo(6)).toBe("failed");
    expect(statusFromVideo(0)).toBe("uploading");
  });
});
