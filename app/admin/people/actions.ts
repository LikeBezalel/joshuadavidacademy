"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, audit, dbMessage, type AdminResult } from "@/lib/admin";
import { kickOutbox } from "@/lib/email/kick";
import type { adminClient } from "@/lib/supabase/admin";

type DB = ReturnType<typeof adminClient>;
const Id = z.uuid();
const Email = z.email().transform((e) => e.trim().toLowerCase());
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/**
 * Find a person by email, or create their account so access can be granted
 * before they first sign in (they sign in with an emailed code as usual).
 */
async function findOrCreate(db: DB, email: string, create: boolean): Promise<{ id: string; created: boolean } | null> {
  const { data } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (data) return { id: data.id, created: false };
  if (!create) return null;
  const { data: u, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error || !u.user) {
    // Created concurrently? Look again.
    const { data: again } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
    return again ? { id: again.id, created: false } : null;
  }
  return { id: u.user.id, created: true };
}

// ---------------------------------------------------------------------------
// Course access
// ---------------------------------------------------------------------------
const Grant = z.object({
  email: Email,
  courseId: Id,
  source: z.enum(["complimentary", "scholarship"]),
  note: z.string().trim().max(500),
});

export async function grantAccess(input: z.input<typeof Grant>): Promise<AdminResult<{ userId: string; result: string }>> {
  const p = Grant.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.path[0] === "email" ? "Enter a valid email address." : "Please check the form.");
  return adminAction(async ({ actor, db }) => {
    const person = await findOrCreate(db, p.data.email, true);
    if (!person) return fail("Couldn't create an account for that email.");
    if (person.created) await audit(db, actor, "account.create_for_grant", "profile", person.id, {});
    const { data, error } = await db.rpc("grant_course_access", {
      p_actor: actor.id, p_user: person.id, p_course: p.data.courseId, p_source: p.data.source, p_note: p.data.note || undefined,
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/students");
    revalidatePath(`/admin/students/${person.id}`);
    kickOutbox();
    return { ok: true, data: { userId: person.id, result: data } };
  });
}

export async function revokeAccess(enrollmentId: string, note: string): Promise<AdminResult> {
  if (!Id.safeParse(enrollmentId).success) return fail("Unknown enrollment.");
  return adminAction(async ({ actor, db }) => {
    const { data: e } = await db.from("enrollments").select("user_id").eq("id", enrollmentId).maybeSingle();
    const { error } = await db.rpc("revoke_course_access", { p_actor: actor.id, p_enrollment: enrollmentId, p_note: note.trim().slice(0, 500) || undefined });
    if (error) return fail(dbMessage(error));
    if (e) revalidatePath(`/admin/students/${e.user_id}`);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Administrators
// ---------------------------------------------------------------------------
export async function addAdmin(email: string): Promise<AdminResult> {
  const p = Email.safeParse(email);
  if (!p.success) return fail("Enter a valid email address.");
  return adminAction(async ({ actor, db }) => {
    // Only existing accounts: the person signs in once first (avoids typos creating admins).
    const person = await findOrCreate(db, p.data, false);
    if (!person) return fail("No account uses that email yet. Ask them to sign in once at the academy, then add them.");
    const { error } = await db.rpc("set_admin_role", { p_actor: actor.id, p_target: person.id, p_is_admin: true });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/administrators");
    return { ok: true };
  });
}

export async function removeAdmin(userId: string): Promise<AdminResult> {
  if (!Id.safeParse(userId).success) return fail("Unknown person.");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("set_admin_role", { p_actor: actor.id, p_target: userId, p_is_admin: false });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/administrators");
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Q&A
// ---------------------------------------------------------------------------
const Answer = z.object({
  questionId: Id,
  body: z.string().trim().min(1, "Write an answer.").max(10000),
  isPublic: z.boolean(),
});

export async function answerQuestion(input: z.input<typeof Answer>): Promise<AdminResult> {
  const p = Answer.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Please check the answer.");
  return adminAction(async ({ actor, db }) => {
    // The insert trigger marks the question answered and queues the student's email.
    const { data, error } = await db.from("answers").insert({
      question_id: p.data.questionId, author_id: actor.id, body: p.data.body, // shown as "Ministry Team"
    }).select("id").single();
    if (error || !data) return fail(dbMessage(error));
    await db.from("questions").update({ is_public: p.data.isPublic }).eq("id", p.data.questionId);
    await audit(db, actor, "question.answer", "question", p.data.questionId, { answer_id: data.id, is_public: p.data.isPublic });
    kickOutbox();
    revalidatePath("/admin/questions");
    revalidatePath("/admin", "layout");
    return { ok: true };
  });
}

export async function editAnswer(answerId: string, body: string): Promise<AdminResult> {
  const b = z.string().trim().min(1, "Write an answer.").max(10000).safeParse(body);
  if (!Id.safeParse(answerId).success) return fail("Unknown answer.");
  if (!b.success) return fail(b.error.issues[0]?.message ?? "Write an answer.");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.from("answers").update({ body: b.data }).eq("id", answerId);
    if (error) return fail(dbMessage(error));
    await audit(db, actor, "question.answer_edit", "answer", answerId);
    revalidatePath("/admin/questions");
    return { ok: true };
  });
}

export async function setQuestionState(questionId: string, patch: { status?: "open" | "closed"; isPublic?: boolean }): Promise<AdminResult> {
  if (!Id.safeParse(questionId).success) return fail("Unknown question.");
  return adminAction(async ({ actor, db }) => {
    const update: { status?: "open" | "closed"; is_public?: boolean } = {};
    if (patch.status) update.status = patch.status;
    if (typeof patch.isPublic === "boolean") update.is_public = patch.isPublic;
    const { error } = await db.from("questions").update(update).eq("id", questionId);
    if (error) return fail(dbMessage(error));
    await audit(db, actor, patch.status ? `question.${patch.status === "closed" ? "close" : "reopen"}` : "question.visibility", "question", questionId, update);
    revalidatePath("/admin/questions");
    revalidatePath("/admin", "layout");
    return { ok: true };
  });
}
