"use server";

import { z } from "zod";
import { AuthError, requireUserForAction } from "@/lib/auth";
import { kickOutbox } from "@/lib/email/kick";
import { createClient } from "@/lib/supabase/server";

export type ReceivedCertificate = { id: string; number: string; recipientName: string; courseTitle: string; issuedAt: string };
export type ReceiveResult = { ok: true; certificate: ReceivedCertificate } | { ok: false; error: string };

const Input = z.object({ courseId: z.uuid(), name: z.string().trim().min(2).max(120) });

/**
 * Confirm the name to print, then issue the certificate. issue_my_certificate
 * re-checks access and completion in the database and is idempotent; it also
 * queues the "course completed" email.
 */
export async function receiveCertificate(input: { courseId: string; name: string }): Promise<ReceiveResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please enter your name as it should appear (2–120 characters)." };
  try {
    const user = await requireUserForAction();
    const supabase = await createClient();
    const { error: pe } = await supabase.from("profiles").update({ full_name: parsed.data.name }).eq("id", user.id);
    if (pe) return { ok: false, error: "We couldn't save your name. Please try again." };
    const { data, error } = await supabase.rpc("issue_my_certificate", { p_course: parsed.data.courseId });
    if (error || !data) {
      if (error?.message === "course_not_complete") return { ok: false, error: "Finish every lesson first, then come back for your certificate." };
      if (error?.code === "42501") return { ok: false, error: "This course isn't in your library." };
      return { ok: false, error: "We couldn't issue your certificate. Please try again." };
    }
    kickOutbox();
    return { ok: true, certificate: { id: data.id, number: data.certificate_number, recipientName: data.recipient_name, courseTitle: data.course_title, issuedAt: data.issued_at } };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: "Your session ended. Please sign in again." };
    throw e;
  }
}
