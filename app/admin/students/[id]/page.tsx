import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GrantAccessForm, RevokeButton } from "@/components/admin/people";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/data/catalog";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Student" };

const SOURCE = { purchase: "Purchased", coupon: "Coupon", complimentary: "Complimentary", scholarship: "Scholarship" } as const;
const REASON = { refund: "refunded", dispute_lost: "dispute lost", admin: "removed by an admin", superseded: "replaced by a purchase" } as const;

export default async function Student({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = adminClient();
  const { data: p } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: enrollments }, { data: orders }, { data: certs }, { data: courses }, { data: progress }, { count: questions }] = await Promise.all([
    db.from("enrollments").select("id, course_id, source, note, created_at, suspended_at, revoked_at, revoked_reason, courses(title)").eq("user_id", id).order("created_at", { ascending: false }),
    db.from("orders").select("id, created_at, amount_total_cents, amount_refunded_cents, currency, status, courses(title)").eq("user_id", id).order("created_at", { ascending: false }),
    db.from("certificates").select("id, certificate_number, issued_at, revoked_at, courses(title)").eq("user_id", id),
    db.from("courses").select("id, title").neq("status", "draft").order("sort_order"),
    db.from("lesson_progress").select("completed_at, lessons!inner(course_id, published)").eq("user_id", id).eq("lessons.published", true),
    db.from("questions").select("id", { count: "exact", head: true }).eq("user_id", id),
  ]);
  const { data: lessonCounts } = await db.from("lessons").select("course_id").eq("published", true);
  const total = new Map<string, number>();
  for (const l of lessonCounts ?? []) total.set(l.course_id, (total.get(l.course_id) ?? 0) + 1);
  const done = new Map<string, number>();
  for (const pr of progress ?? []) if (pr.completed_at) done.set(pr.lessons.course_id, (done.get(pr.lessons.course_id) ?? 0) + 1);
  const date = (s: string) => new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "America/New_York" });

  return (
    <>
      <AdminHeader title={p.full_name || p.email} eyebrow={<Link href="/admin/students" className="hover:underline">← Students</Link>}>
        <span className="flex flex-wrap items-center gap-2">
          {p.email} · joined {date(p.created_at)}
          {p.role === "admin" && <StatusPill tone="gold">Administrator</StatusPill>}
          {p.signup_source && <StatusPill tone="muted">via {p.signup_source}</StatusPill>}
        </span>
      </AdminHeader>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-6 self-start">
          <Panel title="Courses" id="sc-h">
            <ul className="divide-y divide-line">
              {(enrollments ?? []).map((e) => {
                const t = total.get(e.course_id) ?? 0;
                const d = done.get(e.course_id) ?? 0;
                return (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{e.courses?.title}</p>
                      <p className="text-[0.9rem] text-muted">
                        {SOURCE[e.source]} {date(e.created_at)}
                        {e.revoked_at ? ` · ended ${date(e.revoked_at)} (${e.revoked_reason ? REASON[e.revoked_reason as keyof typeof REASON] : "ended"})` : ` · ${d} of ${t} lessons complete`}
                        {e.note && ` · “${e.note}”`}
                      </p>
                    </div>
                    {e.revoked_at ? <StatusPill tone="muted">Ended</StatusPill> : e.suspended_at ? <StatusPill tone="bad">Suspended (dispute)</StatusPill> : <StatusPill tone="ok">Active</StatusPill>}
                    {!e.revoked_at && <RevokeButton enrollmentId={e.id} courseTitle={e.courses?.title ?? "this course"} />}
                  </li>
                );
              })}
              {!enrollments?.length && <li className="py-3 text-muted">No courses yet.</li>}
            </ul>
          </Panel>
          <Panel title="Give a course" id="sg-h"><GrantAccessForm courses={courses ?? []} email={p.email} /></Panel>
        </div>
        <div className="grid grid-cols-1 gap-6 self-start">
          <Panel title="Orders" id="so-h">
            <ul className="grid gap-3">
              {(orders ?? []).map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span><span className="font-bold">{o.courses?.title}</span><span className="block text-[0.9rem] text-muted">{date(o.created_at)}</span></span>
                  <span className="text-right"><span className="tabular font-bold">{formatPrice(o.amount_total_cents)}</span><span className="block"><StatusPill tone={o.status === "paid" ? "ok" : "muted"}>{o.status.replace("_", " ")}</StatusPill></span></span>
                </li>
              ))}
              {!orders?.length && <li className="text-muted">No purchases.</li>}
            </ul>
          </Panel>
          <Panel title="Certificates" id="sct-h">
            <ul className="grid gap-2">
              {(certs ?? []).map((c) => <li key={c.id}><span className="font-bold">{c.courses?.title}</span> <span className="text-muted">· {c.certificate_number} · {date(c.issued_at)}</span> {c.revoked_at && <StatusPill tone="bad">Revoked</StatusPill>}</li>)}
              {!certs?.length && <li className="text-muted">None yet.</li>}
            </ul>
          </Panel>
          <Panel title="Activity" id="sa-h">
            <p>Questions asked: <strong className="tabular">{questions ?? 0}</strong></p>
            <p>Last active: <strong>{p.last_active_at ? date(p.last_active_at) : "—"}</strong></p>
            <p className="mt-3 text-[0.9rem] text-muted">Reflection answers are private to the student and never shown here. Account deletion requests go through support.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
