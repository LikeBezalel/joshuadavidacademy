import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { required } from "@/lib/env";

/** Signed, non-expiring unsubscribe tokens (one-click unsubscribe from emails). */
function key() {
  return process.env.EMAIL_LINK_SIGNING_SECRET || createHash("sha256").update(`unsubscribe:${required("SUPABASE_SECRET_KEY")}`).digest("hex");
}
export function unsubscribeToken(userId: string, list: "announcements" | "reminders") {
  return createHmac("sha256", key()).update(`${list}:${userId}`).digest("base64url").slice(0, 32);
}
export function checkUnsubscribeToken(userId: string, list: "announcements" | "reminders", token: string) {
  const want = Buffer.from(unsubscribeToken(userId, list));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}
