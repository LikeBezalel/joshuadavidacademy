import "server-only";
import { after } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { defaultSender, processOutbox } from "./outbox";
import { reportError } from "@/lib/observability";

/** Send queued email right after the response, instead of waiting for the next cron minute. */
export function kickOutbox() {
  after(async () => {
    const sender = defaultSender();
    if (!sender) return;
    await processOutbox(adminClient(), sender, 20).catch((e) => reportError("outbox", e));
  });
}
