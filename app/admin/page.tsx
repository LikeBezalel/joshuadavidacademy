import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/data/catalog";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Dashboard" };

function Stat({ label, value, href, note }: { label: string; value: string | number; href?: string; note?: string }) {
  const body = (
    <>
      <p className="eyebrow text-muted">{label}</p>
      <p className="font-display tabular mt-2 text-[2.4rem] leading-none font-extrabold">{value}</p>
      {note && <p className="mt-2 text-[0.9rem] text-muted">{note}</p>}
    </>
  );
  return href ? <Link href={href} className="card block p-5 transition-transform hover:-translate-y-0.5">{body}</Link> : <div className="card p-5">{body}</div>;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

export default async function Dashboard() {
  const db = adminClient();
  const weekAgo = daysAgo(7);
  const [students, newStudents, active, open, { data: orders }, review, { data: recentQ }, { data: lessons }] = await Promise.all([
    db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    db.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
    db.from("profiles").select("id", { count: "exact", head: true }).gte("last_active_at", weekAgo),
    db.from("questions").select("id", { count: "exact", head: true }).eq("status", "open"),
    db.from("orders").select("id, created_at, amount_total_cents, amount_refunded_cents, status, livemode, courses(title), profiles(full_name, email)").order("created_at", { ascending: false }).limit(1000),
    db.from("orders").select("id", { count: "exact", head: true }).eq("needs_review", true),
    db.from("questions").select("id, body, created_at, lessons(title, courses(title))").eq("status", "open").order("created_at").limit(4),
    db.from("lessons").select("id, title, course_id, courses!inner(title, status), lesson_media(video_status)").eq("published", true).neq("courses.status", "archived"),
  ]);
  const net = (orders ?? []).reduce((s, o) => s + o.amount_total_cents - o.amount_refunded_cents, 0);
  const weekNet = (orders ?? []).filter((o) => o.created_at >= weekAgo).reduce((s, o) => s + o.amount_total_cents - o.amount_refunded_cents, 0);
  const attention = (lessons ?? []).filter((l) => l.lesson_media?.video_status !== "ready");

  return (
    <>
      <AdminHeader title="Dashboard" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Students" value={students.count ?? 0} note={`${newStudents.count ?? 0} new this week`} href="/admin/students" />
        <Stat label="Active this week" value={active.count ?? 0} />
        <Stat label="Questions waiting" value={open.count ?? 0} href="/admin/questions" />
        <Stat label="Sales (net)" value={formatPrice(net)} note={`${formatPrice(weekNet)} this week`} href="/admin/orders" />
      </div>

      {(review.count ?? 0) > 0 && (
        <Link href="/admin/orders?review=1" className="mt-6 flex items-center gap-3 rounded-2xl bg-danger/10 p-4 font-bold text-danger">
          {review.count} order{review.count === 1 ? " needs" : "s need"} review (refund or dispute) →
        </Link>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Waiting for an answer" id="dq-h" actions={<Link href="/admin/questions" className="font-bold underline">Open inbox</Link>}>
          <ul className="divide-y divide-line">
            {(recentQ ?? []).map((q) => (
              <li key={q.id} className="py-3">
                <p className="text-[0.9rem] text-muted">{q.lessons?.courses?.title} · {q.lessons?.title}</p>
                <p className="line-clamp-2">{q.body}</p>
              </li>
            ))}
            {!recentQ?.length && <li className="py-3 text-muted">All caught up.</li>}
          </ul>
        </Panel>
        <Panel title="Recent sales" id="ds-h">
          <ul className="divide-y divide-line">
            {(orders ?? []).slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0"><span className="block truncate font-bold">{o.courses?.title}</span><span className="block truncate text-[0.9rem] text-muted">{o.profiles?.full_name || o.profiles?.email || "—"}</span></span>
                <span className="text-right"><span className="tabular block font-bold">{formatPrice(o.amount_total_cents)}</span>{!o.livemode && <StatusPill tone="muted">test</StatusPill>}</span>
              </li>
            ))}
            {!orders?.length && <li className="py-3 text-muted">No sales yet.</li>}
          </ul>
        </Panel>
        <Panel title="Lessons that need video" id="dl-h">
          <ul className="divide-y divide-line">
            {attention.slice(0, 8).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                <Link href={`/admin/courses/${l.course_id}/lessons/${l.id}`} className="min-w-0 hover:underline"><span className="block truncate font-bold">{l.title}</span><span className="block truncate text-[0.9rem] text-muted">{l.courses.title}</span></Link>
                <StatusPill tone={l.lesson_media?.video_status === "failed" ? "bad" : l.lesson_media?.video_status === "processing" || l.lesson_media?.video_status === "uploading" ? "gold" : "muted"}>
                  {l.lesson_media?.video_status === "failed" ? "Failed" : l.lesson_media?.video_status === "processing" ? "Processing" : l.lesson_media?.video_status === "uploading" ? "Uploading" : "No video"}
                </StatusPill>
              </li>
            ))}
            {!attention.length && <li className="py-3 text-muted">Every published lesson has a video.</li>}
          </ul>
          {attention.length > 8 && <p className="mt-2 text-[0.9rem] text-muted">and {attention.length - 8} more</p>}
        </Panel>
      </div>
    </>
  );
}
