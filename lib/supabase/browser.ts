"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/** Browser client (publishable key). Used for sign-in so Supabase sees each
 * student's own IP for its per-IP rate limits (review AUTH-01). */
export function getBrowserClient() {
  if (!client) client = createBrowserClient<Database>(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey);
  return client;
}
