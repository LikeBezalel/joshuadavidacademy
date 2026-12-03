"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, dbMessage, type AdminResult } from "@/lib/admin";

const Id = z.uuid();
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Fix the printed name (typo, preferred name). Audited in the database. */
export async function correctCertificateName(id: string, name: string): Promise<AdminResult> {
  const n = name.trim();
  if (!Id.safeParse(id).success || n.length < 2 || n.length > 120) return fail("Enter the name as it should be printed (2–120 characters).");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("correct_certificate_name", { p_actor: actor.id, p_certificate: id, p_name: n });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/certificates");
    return { ok: true };
  });
}

/** Revoke (the public check then shows "revoked"). A refund never does this automatically (Q4). */
export async function revokeCertificate(id: string, reason: string): Promise<AdminResult> {
  const r = reason.trim().slice(0, 500);
  if (!Id.safeParse(id).success || !r) return fail("Please give a reason. It is shown to the student and kept in the audit log.");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("revoke_certificate", { p_actor: actor.id, p_certificate: id, p_reason: r });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/certificates");
    return { ok: true };
  });
}

export async function restoreCertificate(id: string, note: string): Promise<AdminResult> {
  if (!Id.safeParse(id).success) return fail("Unknown certificate.");
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("restore_certificate", { p_actor: actor.id, p_certificate: id, p_note: note.trim().slice(0, 500) });
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin/certificates");
    return { ok: true };
  });
}
