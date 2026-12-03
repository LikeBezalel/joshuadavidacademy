"use server";

import { render } from "@react-email/render";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminAction, dbMessage, type AdminResult } from "@/lib/admin";
import { announcementEmail } from "@/lib/email/build";
import { kickOutbox } from "@/lib/email/kick";
import { allowedRecipient, defaultSender } from "@/lib/email/outbox";
import { publicEnv } from "@/lib/env";

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const Draft = z.object({
  subject: z.string().trim().min(1, "Add a subject.").max(200, "Keep the subject under 200 characters."),
  body: z.string().trim().min(1, "Write the message.").max(20000, "The message is too long (20,000 characters max)."),
  courseId: z.uuid().nullable(),
});
const Id = z.uuid();

/** Create a draft and open it. */
export async function createAnnouncement(input: z.input<typeof Draft>): Promise<AdminResult> {
  const p = Draft.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Please check the form.");
  const r = await adminAction(async ({ actor, db }) => {
    const { data, error } = await db.from("announcements").insert({ subject: p.data.subject, body: p.data.body, course_id: p.data.courseId, created_by: actor.id }).select("id").single();
    if (error) return fail(dbMessage(error));
    return { ok: true as const, data: data.id };
  });
  if (!r.ok) return r;
  redirect(`/admin/announcements/${r.data}`);
}

/** Edit a draft (sent announcements are history and can't change). */
export async function updateAnnouncement(id: string, input: z.input<typeof Draft>): Promise<AdminResult> {
  const p = Draft.safeParse(input);
  if (!Id.safeParse(id).success || !p.success) return fail(p.error?.issues[0]?.message ?? "Please check the form.");
  return adminAction(async ({ db }) => {
    const { data, error } = await db.from("announcements").update({ subject: p.data.subject, body: p.data.body, course_id: p.data.courseId }).eq("id", id).is("sent_at", null).select("id");
    if (error) return fail(dbMessage(error));
    if (!data.length) return fail("This announcement was already sent, so it can't be edited.");
    revalidatePath(`/admin/announcements/${id}`);
    return { ok: true };
  });
}

export async function deleteAnnouncement(id: string): Promise<AdminResult> {
  if (!Id.safeParse(id).success) return fail("Unknown announcement.");
  const r = await adminAction(async ({ db }) => {
    const { data, error } = await db.from("announcements").delete().eq("id", id).is("sent_at", null).select("id");
    if (error) return fail(dbMessage(error));
    if (!data.length) return fail("Sent announcements are kept for the record.");
    return { ok: true };
  });
  if (!r.ok) return r;
  redirect("/admin/announcements");
}

/** Rendered HTML for the preview frame. */
export async function previewAnnouncement(input: z.input<typeof Draft>): Promise<AdminResult<string>> {
  const p = Draft.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Please check the form.");
  return adminAction(async ({ db }) => {
    const built = await announcementEmail(db, p.data, `${publicEnv.siteUrl}/unsubscribe`);
    return { ok: true, data: await render(built.react) };
  });
}

/** Send the saved draft to the signed-in administrator only. */
export async function sendTestAnnouncement(id: string): Promise<AdminResult<string>> {
  if (!Id.safeParse(id).success) return fail("Unknown announcement.");
  return adminAction(async ({ actor, db }) => {
    const sender = defaultSender();
    if (!sender) return fail("Email isn't set up yet (RESEND_API_KEY and EMAIL_FROM).");
    if (!allowedRecipient(actor.email)) return fail("Your address isn't on this environment's EMAIL_ALLOWLIST.");
    const { data: a } = await db.from("announcements").select("subject, body, course_id").eq("id", id).single();
    if (!a) return fail("Unknown announcement.");
    const built = await announcementEmail(db, { subject: a.subject, body: a.body, courseId: a.course_id }, `${publicEnv.siteUrl}/unsubscribe`);
    const r = await sender.send({
      to: actor.email,
      subject: `[Test] ${built.subject}`,
      html: await render(built.react),
      text: await render(built.react, { plainText: true }),
      idempotencyKey: `jda-announcement-test/${id}/${crypto.randomUUID()}`,
      tag: "announcement_test",
    });
    return r.ok ? { ok: true, data: actor.email } : fail(`The test didn't send (${r.error.split(":")[0]}). Try again in a minute.`);
  });
}

/** Queue it for every student who opted in. Idempotent in the database. */
export async function sendAnnouncement(id: string): Promise<AdminResult<number>> {
  if (!Id.safeParse(id).success) return fail("Unknown announcement.");
  return adminAction(async ({ actor, db }) => {
    const { data, error } = await db.rpc("queue_announcement", { p_actor: actor.id, p_announcement: id });
    if (error) return fail(dbMessage(error));
    kickOutbox();
    revalidatePath("/admin/announcements");
    revalidatePath(`/admin/announcements/${id}`);
    return { ok: true, data: data ?? 0 };
  });
}
