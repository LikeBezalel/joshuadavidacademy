import type { Metadata } from "next";
import Link from "next/link";
import { AnnouncementComposer } from "@/components/admin/announcements";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Announcements" };

export default async function Announcements() {
  const db = adminClient();
  const [{ data: list }, { data: courses }, { count: recipients }] = await Promise.all([
    db.from("announcements").select("id, subject, created_at, sent_at, recipient_count").order("created_at", { ascending: false }).limit(100),
    db.from("courses").select("id, title").eq("status", "published").order("sort_order"),
    db.from("profiles").select("id", { count: "exact", head: true }).eq("marketing_opt_in", true),
  ]);
  const date = (s: string) => new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "America/New_York" });
  return (
    <>
      <AdminHeader title="Announcements">Email news to the {recipients ?? 0} students who chose to hear about new courses.</AdminHeader>
      <div className="grid grid-cols-1 gap-6">
        <Panel title="New announcement" id="an-new">
          <AnnouncementComposer draft={{ subject: "", body: "", courseId: null }} courses={courses ?? []} recipients={recipients ?? 0} />
        </Panel>
        <Panel title="Drafts and sent" id="an-list">
          <ul className="divide-y divide-line">
            {(list ?? []).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/announcements/${a.id}`} className="font-bold hover:underline">{a.subject}</Link>
                  <p className="text-[0.95rem] text-muted">{a.sent_at ? `Sent ${date(a.sent_at)} to ${a.recipient_count ?? 0}` : `Draft from ${date(a.created_at)}`}</p>
                </div>
                {a.sent_at ? <StatusPill tone="ok">Sent</StatusPill> : <StatusPill tone="muted">Draft</StatusPill>}
              </li>
            ))}
            {!list?.length && <li className="py-6 text-center text-muted">Nothing yet.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
