import "server-only";
import type { Json } from "@/lib/database.types";
import { AuthError, requireAdminForAction, type SessionUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/observability";

export type AdminResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/**
 * Wraps an admin server action (PLAN §admin writes): re-checks the admin role
 * in the database on every call, then runs with the secret-key client.
 * Expected failures return a message; unexpected ones are logged and
 * reported generically (no internals reach the browser).
 */
export async function adminAction<T>(
  fn: (ctx: { actor: SessionUser; db: ReturnType<typeof adminClient> }) => Promise<AdminResult<T>>,
): Promise<AdminResult<T>> {
  let actor: SessionUser;
  try {
    actor = await requireAdminForAction();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.code === "forbidden" ? "Only administrators can do that." : "Your session ended. Please sign in again." };
    throw e;
  }
  try {
    return await fn({ actor, db: adminClient() });
  } catch (e) {
    reportError("admin action", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/** Audit a single-row admin write (multi-step RPCs audit themselves). */
export async function audit(db: ReturnType<typeof adminClient>, actor: SessionUser, action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
  const { error } = await db.rpc("log_admin_action", { p_actor: actor.id, p_action: action, p_target_type: targetType, p_target_id: targetId, p_details: details as Json });
  if (error) throw error;
}

/** Map well-known database errors raised by our functions/triggers to plain messages. */
export function dbMessage(error: { message?: string; code?: string } | null | undefined, fallback = "Something went wrong. Please try again."): string {
  const m = error?.message ?? "";
  const known: Record<string, string> = {
    course_has_students: "Students are enrolled in this course, so it can't go back to draft or be deleted. Archive it instead.",
    cannot_remove_last_admin: "You can't remove the last administrator.",
    user_not_found: "No account was found for that person.",
    enrollment_not_active: "That access has already been removed.",
    certificate_not_active: "That certificate is already revoked.",
    certificate_not_revoked: "That certificate is already active.",
    certificate_not_found: "That certificate no longer exists.",
    invalid_certificate_name: "Enter the name as it should be printed (up to 120 characters).",
    announcement_not_found: "That announcement no longer exists.",
  };
  for (const [k, v] of Object.entries(known)) if (m.includes(k)) return v;
  // FK restrict: lessons/prompts with student history (progress, questions, quiz attempts, answers).
  if (error?.code === "23503") return "Students already have history on this, so it can't be deleted. Unpublish or edit it instead.";
  if (error?.code === "23505") return m.includes("slug") ? "That web address is already used by another course." : "That value is already in use.";
  return fallback;
}
