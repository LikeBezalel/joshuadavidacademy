"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AuthError, requireUserForAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Result = { ok: true } | { ok: false; error: string };
const session = { ok: false as const, error: "Your session ended. Please sign in again." };

const Name = z.string().trim().max(120);

/** Students may update only full_name and the two email preferences (column grants + RLS). */
export async function updateName(name: string): Promise<Result> {
  const p = Name.safeParse(name);
  if (!p.success) return { ok: false, error: "Please keep your name under 120 characters." };
  try {
    const user = await requireUserForAction();
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update({ full_name: p.data || null }).eq("id", user.id);
    if (error) return { ok: false, error: "We couldn't save your name. Please try again." };
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return session;
    throw e;
  }
}

const Prefs = z.object({ marketing_opt_in: z.boolean(), reminder_emails: z.boolean() }).partial();

export async function updatePreferences(prefs: z.input<typeof Prefs>): Promise<Result> {
  const p = Prefs.safeParse(prefs);
  if (!p.success || !Object.keys(p.data).length) return { ok: false, error: "Nothing to save." };
  try {
    const user = await requireUserForAction();
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update(p.data).eq("id", user.id);
    if (error) return { ok: false, error: "We couldn't save that setting. Please try again." };
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return session;
    throw e;
  }
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
