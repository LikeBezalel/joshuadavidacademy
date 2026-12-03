/**
 * Environment access. Public values may be read anywhere; server secrets only
 * through serverEnv() (which imports "server-only" transitively via callers).
 * Nothing account-specific is hard-coded: every key comes from the environment.
 */
export const publicEnv = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
};

export function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function optional(name: string): string | undefined {
  const v = process.env[name];
  return v ? v : undefined;
}
