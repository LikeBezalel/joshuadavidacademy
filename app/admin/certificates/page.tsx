import type { Metadata } from "next";
import Link from "next/link";
import { CertificateControls } from "@/components/admin/certificates";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Certificates" };

const PAGE = 50;

export default async function Certificates({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const db = adminClient();
  let query = db
    .from("certificates")
    .select("id, user_id, certificate_number, recipient_name, course_title, issued_at, revoked_at, revoked_reason, profiles(email)", { count: "exact" });
  if (q) {
    const safe = q.replace(/[%_,()"\\]/g, " ");
    query = query.or(`certificate_number.ilike.%${safe}%,recipient_name.ilike.%${safe}%,course_title.ilike.%${safe}%`);
  }
  const { data: certs, count } = await query.order("issued_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const date = (s: string) => new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "America/New_York" });

  return (
    <>
      <AdminHeader title="Certificates">{count ?? 0} issued. Refunds never revoke a certificate; only an administrator can.</AdminHeader>
      <Panel>
        <form className="mb-5 flex flex-wrap gap-3" role="search">
          <label htmlFor="c-q" className="sr-only">Search by number, name or course</label>
          <input id="c-q" name="q" defaultValue={q} placeholder="Search by number, name or course" className="min-h-12 flex-1 rounded-full border border-line bg-paper px-5 focus:border-ink focus:outline-none" />
          <button className="min-h-12 rounded-full bg-ink px-6 font-bold text-paper">Search</button>
        </form>
        <ul className="divide-y divide-line">
          {(certs ?? []).map((c) => (
            <li key={c.id} className="grid gap-2 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="min-w-0">
                <p className="font-bold">
                  {c.recipient_name} {c.revoked_at ? <StatusPill tone="bad">Revoked</StatusPill> : <StatusPill tone="ok">Valid</StatusPill>}
                </p>
                <p className="text-[0.95rem] text-muted">
                  {c.course_title} · <span className="tabular">{c.certificate_number}</span> · {date(c.issued_at)} ·{" "}
                  <Link href={`/admin/students/${c.user_id}`} className="underline">{c.profiles?.email ?? "student"}</Link> ·{" "}
                  <Link href={`/certificates/${c.id}`} className="underline">View</Link>
                </p>
                {c.revoked_reason && <p className="text-[0.95rem] text-danger">Reason: {c.revoked_reason}</p>}
              </div>
              <CertificateControls id={c.id} name={c.recipient_name} revoked={!!c.revoked_at} />
            </li>
          ))}
          {!certs?.length && <li className="py-6 text-center text-muted">{q ? "No certificates match." : "No certificates yet."}</li>}
        </ul>
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
            {page > 1 ? <Link className="font-bold underline" href={`?${new URLSearchParams({ q, page: String(page - 1) })}`}>Previous</Link> : <span />}
            <span className="text-muted">Page {page} of {pages}</span>
            {page < pages ? <Link className="font-bold underline" href={`?${new URLSearchParams({ q, page: String(page + 1) })}`}>Next</Link> : <span />}
          </nav>
        )}
      </Panel>
    </>
  );
}
