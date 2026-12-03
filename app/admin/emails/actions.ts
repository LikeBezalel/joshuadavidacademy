"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, audit, dbMessage, type AdminResult } from "@/lib/admin";
import { kickOutbox } from "@/lib/email/kick";

/** Put a failed email back in the queue (e.g. after fixing a typo'd address or an outage). */
export async function retryEmail(id: string): Promise<AdminResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Unknown email." };
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db
      .from("email_outbox")
      .update({ status: "queued", attempts: 0, next_attempt_at: new Date().toISOString(), locked_until: null, last_error: null })
      .eq("id", id)
      .eq("status", "failed")
      .select("id");
    if (error) return { ok: false, error: dbMessage(error) };
    if (!data.length) return { ok: false, error: "Only failed emails can be retried." };
    await audit(db, actor, "email.retry", "email", id);
    kickOutbox();
    revalidatePath("/admin/emails");
    return { ok: true };
  });
}
