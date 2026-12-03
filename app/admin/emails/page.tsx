import type { Metadata } from "next";
import Link from "next/link";
import { RetryEmailButton } from "@/components/admin/emails";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Email log" };

const KINDS = {
  purchase_receipt: "Receipt",
  access_granted: "Access granted",
  refund_processed: "Refund",
  question_received: "New question (to admins)",
  answer_posted: "Answer posted",
  course_completed: "Course completed",
  study_reminder: "Study reminder",
  announcement: "Announcement",
} as const;
const STATUSES = ["queued", "sending", "sent", "failed", "suppressed"] as const;
const PAGE = 50;

const tone = (status: string, delivery: string | null) =>
  delivery === "bounced" || delivery === "complained" || status === "failed" ? "bad" : delivery === "delivered" ? "ok" : status === "suppressed" ? "muted" : status === "sent" ? "ok" : "warn";

export default async function EmailLog({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const kind = (Object.keys(KINDS) as (keyof typeof KINDS)[]).find((k) => k === sp.kind);
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const db = adminClient();

  let query = db.from("email_outbox").select("id, kind, to_email, status, delivery_status, attempts, last_error, created_at, sent_at", { count: "exact" });
  if (status) query = query.eq("status", status);
  if (kind) query = query.eq("kind", kind);
  if (q) query = query.ilike("to_email", `%${q.replace(/[%_\\]/g, " ")}%`);
  const [{ data: rows, count }, { count: failed }, { count: queued }] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    db.from("email_outbox").select("id", { count: "exact", head: true }).eq("status", "failed"),
    db.from("email_outbox").select("id", { count: "exact", head: true }).in("status", ["queued", "sending"]),
  ]);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const when = (s: string) => new Date(s).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ status, kind, q: q || undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${p}`;
  };

  return (
    <>
      <AdminHeader title="Email log">{queued ?? 0} waiting to send · {failed ?? 0} failed</AdminHeader>
      <Panel>
        <form className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]" role="search">
          <label htmlFor="e-q" className="sr-only">Search by address</label>
          <input id="e-q" name="q" defaultValue={q} placeholder="Search by address" className="min-h-12 rounded-full border border-line bg-paper px-5 focus:border-ink focus:outline-none" />
          <label htmlFor="e-status" className="sr-only">Status</label>
          <select id="e-status" name="status" defaultValue={status ?? ""} className="min-h-12 rounded-full border border-line bg-paper px-4">
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
          </select>
          <label htmlFor="e-kind" className="sr-only">Kind</label>
          <select id="e-kind" name="kind" defaultValue={kind ?? ""} className="min-h-12 rounded-full border border-line bg-paper px-4">
            <option value="">Any kind</option>
            {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <button className="min-h-12 rounded-full bg-ink px-6 font-bold text-paper">Filter</button>
        </form>
        <ul className="divide-y divide-line">
          {(rows ?? []).map((r) => (
            <li key={r.id} className="grid gap-1 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="min-w-0">
                <p className="font-bold">
                  {KINDS[r.kind as keyof typeof KINDS] ?? r.kind} <span className="font-normal break-all text-muted">to {r.to_email}</span>
                </p>
                <p className="text-[0.95rem] text-muted">
                  <StatusPill tone={tone(r.status, r.delivery_status)}>{r.delivery_status ?? r.status}</StatusPill> {when(r.created_at)}
                  {r.attempts > 1 && ` · ${r.attempts} attempts`}
                  {r.last_error && <span className="block break-all text-danger">{r.last_error}</span>}
                </p>
              </div>
              {r.status === "failed" && <RetryEmailButton id={r.id} />}
            </li>
          ))}
          {!rows?.length && <li className="py-6 text-center text-muted">No emails match.</li>}
        </ul>
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
            {page > 1 ? <Link className="font-bold underline" href={qs({ page: String(page - 1) })}>Previous</Link> : <span />}
            <span className="text-muted">Page {page} of {pages}</span>
            {page < pages ? <Link className="font-bold underline" href={qs({ page: String(page + 1) })}>Next</Link> : <span />}
          </nav>
        )}
        <p className="mt-5 text-[0.95rem] text-muted">Suppressed means not sent on purpose: the student turned that email off, the address bounced before, or (on staging) it isn&rsquo;t on the allowlist.</p>
      </Panel>
    </>
  );
}
