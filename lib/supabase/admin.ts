import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv, required } from "@/lib/env";

let admin: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Secret-key client: bypasses RLS. Server code only, and only AFTER
 * requireUser()/requireAdmin() or a verified webhook/cron secret.
 */
export function adminClient() {
  if (!admin) {
    admin = createClient<Database>(publicEnv.supabaseUrl, required("SUPABASE_SECRET_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}
