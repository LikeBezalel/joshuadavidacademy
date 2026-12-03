import type { Metadata } from "next";
import Link from "next/link";
import { GrantAccessForm } from "@/components/admin/people";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Students" };

const PAGE = 50;

export default async function Students({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const db = adminClient();
  let query = db.from("profiles").select("id, email, full_name, role, created_at, last_active_at, enrollments!enrollments_user_id_fkey(id, revoked_at, suspended_at)", { count: "exact" });
  if (q) {
    const safe = q.replace(/[%_,()"\\]/g, " ");
    query = query.or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%`);
  }
  const [{ data: people, count }, { data: courses }] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    db.from("courses").select("id, title").neq("status", "draft").order("sort_order"),
  ]);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "America/New_York" }) : "—");

  return (
    <>
      <AdminHeader title="Students">{count ?? 0} accounts</AdminHeader>
      <div className="grid grid-cols-1 gap-6">
        <Panel title="Give someone a course" id="grant-h">
          <GrantAccessForm courses={courses ?? []} />
        </Panel>
        <Panel>
          <form className="mb-5 flex flex-wrap gap-3" role="search">
            <label htmlFor="s-q" className="sr-only">Search by name or email</label>
            <input id="s-q" name="q" defaultValue={q} placeholder="Search by name or email" className="min-h-12 flex-1 rounded-full border border-line bg-paper px-5 focus:border-ink focus:outline-none" />
            <button className="min-h-12 rounded-full bg-ink px-6 font-bold text-paper">Search</button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left">
              <thead className="text-[0.9rem] text-muted"><tr><th className="py-2 pr-4 font-bold">Name</th><th className="py-2 pr-4 font-bold">Courses</th><th className="py-2 pr-4 font-bold">Joined</th><th className="py-2 font-bold">Last active</th></tr></thead>
              <tbody className="divide-y divide-line">
                {(people ?? []).map((p) => {
                  const active = p.enrollments.filter((e) => !e.revoked_at);
                  return (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <Link href={`/admin/students/${p.id}`} className="font-bold hover:underline">{p.full_name || p.email}</Link>
                        {p.full_name && <span className="block text-[0.9rem] text-muted">{p.email}</span>}
                        {p.role === "admin" && <StatusPill tone="gold">Admin</StatusPill>}
                      </td>
                      <td className="tabular py-3 pr-4">{active.length}{active.some((e) => e.suspended_at) && <span className="ml-2"><StatusPill tone="bad">Suspended</StatusPill></span>}</td>
                      <td className="py-3 pr-4">{date(p.created_at)}</td>
                      <td className="py-3">{date(p.last_active_at)}</td>
                    </tr>
                  );
                })}
                {!people?.length && <tr><td colSpan={4} className="py-6 text-center text-muted">No one matches.</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-5 flex items-center gap-3">
              {page > 1 && <Link className="font-bold underline" href={`/admin/students?${new URLSearchParams({ q, page: String(page - 1) })}`}>← Newer</Link>}
              <span className="text-muted">Page {page} of {pages}</span>
              {page < pages && <Link className="font-bold underline" href={`/admin/students?${new URLSearchParams({ q, page: String(page + 1) })}`}>Older →</Link>}
            </nav>
          )}
        </Panel>
      </div>
    </>
  );
}
