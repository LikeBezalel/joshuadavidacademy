import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CertificateData } from "@/components/certificate/certificate";

export type MyCertificate = CertificateData & { id: string; courseSlug: string | null; revokedReason: string | null };

/** A certificate the caller may read under RLS (their own, or any for admins). */
export async function getCertificate(id: string): Promise<MyCertificate | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("certificates")
    .select("id, certificate_number, recipient_name, course_title, issued_at, revoked_at, revoked_reason, courses(slug)")
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;
  return {
    id: c.id,
    number: c.certificate_number,
    recipientName: c.recipient_name,
    courseTitle: c.course_title,
    issuedAt: c.issued_at,
    revoked: !!c.revoked_at,
    revokedReason: c.revoked_reason,
    courseSlug: c.courses?.slug ?? null,
  };
}

export type Verification = { recipientName: string; courseTitle: string; issuedAt: string; valid: boolean } | null;

/** Public check by number (only what is printed on the certificate). */
export async function verifyCertificate(number: string): Promise<Verification> {
  const n = number.trim().toUpperCase();
  if (!/^JDA-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(n)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("verify_certificate", { p_number: n });
  const row = data?.[0];
  return row ? { recipientName: row.recipient_name, courseTitle: row.course_title, issuedAt: row.issued_at, valid: row.is_valid } : null;
}

/** Normalise what a person typed: spaces, missing dashes, lower case, missing "JDA". */
export function normaliseNumber(input: string): string {
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^JDA(?=[0-9A-Z]{8}$)/, "");
  return raw.length === 8 ? `JDA-${raw.slice(0, 4)}-${raw.slice(4)}` : input.trim().toUpperCase();
}
