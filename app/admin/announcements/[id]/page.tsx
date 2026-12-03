import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnnouncementComposer } from "@/components/admin/announcements";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Announcement" };

export default async function AnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = adminClient();
  const { data: a } = await db.from("announcements").select("id, subject, body, course_id, sent_at, recipient_count, courses(title)").eq("id", id).maybeSingle();
  if (!a) notFound();

  if (a.sent_at) {
    const [{ data: jobs }] = await Promise.all([db.from("email_outbox").select("status, delivery_status").eq("kind", "announcement").eq("payload->>announcement_id", id)]);
    const tally = (jobs ?? []).reduce<Record<string, number>>((t, j) => {
      const k = j.delivery_status ?? j.status;
      t[k] = (t[k] ?? 0) + 1;
      return t;
    }, {});
    return (
      <>
        <AdminHeader title={a.subject} eyebrow={<Link href="/admin/announcements" className="hover:underline">Announcements</Link>}>
          Sent {new Date(a.sent_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })} to {a.recipient_count ?? 0} students.
        </AdminHeader>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel title="Message">
            <div className="grid gap-4 whitespace-pre-line text-ink-soft">{a.body}</div>
            {a.courses && <p className="mt-4 text-muted">Links to {a.courses.title}.</p>}
          </Panel>
          <Panel title="Delivery">
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2">
              {Object.entries(tally).sort().map(([k, n]) => (
                <div key={k} className="contents"><dt className="capitalize">{k}</dt><dd className="tabular text-right font-bold">{n}</dd></div>
              ))}
            </dl>
            <Link href="/admin/emails?kind=announcement" className="mt-4 inline-block font-bold underline">Email log</Link>
          </Panel>
        </div>
      </>
    );
  }

  const [{ data: courses }, { count: recipients }] = await Promise.all([
    db.from("courses").select("id, title").eq("status", "published").order("sort_order"),
    db.from("profiles").select("id", { count: "exact", head: true }).eq("marketing_opt_in", true),
  ]);
  return (
    <>
      <AdminHeader title="Draft announcement" eyebrow={<Link href="/admin/announcements" className="hover:underline">Announcements</Link>} />
      <Panel>
        <AnnouncementComposer key={a.id} draft={{ id: a.id, subject: a.subject, body: a.body, courseId: a.course_id }} courses={courses ?? []} recipients={recipients ?? 0} />
      </Panel>
    </>
  );
}
