import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string };

/** Verified identity for this request (JWT verified by getClaims), or null. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, email: String(data.claims.email ?? "") };
});

/** Pages: redirect to sign-in. Server actions: use requireUserForAction. */
export async function requireUser(nextPath = "/home"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/**
 * Admin check reads profiles.role from the database on EVERY call (Decision 7):
 * a removed admin loses access on the next request even with a valid JWT.
 */
export const isAdmin = cache(async (userId: string): Promise<boolean> => {
  const { data, error } = await adminClient().rpc("user_is_admin", { p_user: userId });
  if (error) throw new Error("admin_check_failed");
  return data === true;
});

export async function requireAdmin(nextPath = "/admin"): Promise<SessionUser> {
  const user = await requireUser(nextPath);
  if (!(await isAdmin(user.id))) redirect("/home?notice=admin_only");
  return user;
}

export class AuthError extends Error {
  constructor(public code: "unauthenticated" | "forbidden") {
    super(code);
  }
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function requireUserForAction(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("unauthenticated");
  return user;
}

export async function requireAdminForAction(): Promise<SessionUser> {
  const user = await requireUserForAction();
  if (!(await isAdmin(user.id))) throw new AuthError("forbidden");
  return user;
}
