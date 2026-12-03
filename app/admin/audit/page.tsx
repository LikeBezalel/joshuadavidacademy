import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Audit log" };

const PAGE = 100;

export default async function Audit({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const sp = await searchParams;
  const before = Number(sp.before) || null;
  const db = adminClient();
  let q = db.from("audit_log").select("id, occurred_at, actor_id, action, target_type, target_id, details").order("id", { ascending: false }).limit(PAGE);
  if (before) q = q.lt("id", before);
  const { data: rows } = await q;
  const actors = [...new Set((rows ?? []).map((r) => r.actor_id).filter((a): a is string => !!a))];
  const { data: people } = actors.length ? await db.from("profiles").select("id, email, full_name").in("id", actors) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id, p.full_name || p.email]));
  const last = rows?.at(-1)?.id;

  return (
    <>
      <AdminHeader title="Audit log">Every administrator change, newest first. Entries can&rsquo;t be edited or deleted.</AdminHeader>
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-[0.95rem]">
            <thead className="text-muted"><tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Who</th><th className="py-2 pr-4">What</th><th className="py-2">Details</th></tr></thead>
            <tbody className="divide-y divide-line align-top">
              {(rows ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 whitespace-nowrap">{new Date(r.occurred_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })}</td>
                  <td className="py-2.5 pr-4">{r.actor_id ? (who.get(r.actor_id) ?? "Removed account") : "System"}</td>
                  <td className="py-2.5 pr-4 font-bold">{r.action}</td>
                  <td className="py-2.5 font-mono text-[0.85rem] break-all text-muted">{r.target_type}{r.target_id ? ` ${r.target_id.slice(0, 8)}` : ""} {Object.keys(r.details ?? {}).length ? JSON.stringify(r.details).slice(0, 200) : ""}</td>
                </tr>
              ))}
              {!rows?.length && <tr><td colSpan={4} className="py-6 text-center text-muted">No entries.</td></tr>}
            </tbody>
          </table>
        </div>
        {rows?.length === PAGE && last && <Link href={`/admin/audit?before=${last}`} className="mt-5 inline-block font-bold underline">Older entries →</Link>}
      </Panel>
    </>
  );
}
