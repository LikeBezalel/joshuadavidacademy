import type { Metadata } from "next";
import Link from "next/link";
import { QuestionCard, type InboxQuestion } from "@/components/admin/people";
import { AdminHeader } from "@/components/admin/ui";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Q&A inbox" };

const TABS = [["open", "Waiting"], ["answered", "Answered"], ["closed", "Closed"]] as const;

export default async function Questions({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const status = (TABS.find(([k]) => k === sp.status)?.[0] ?? "open") as "open" | "answered" | "closed";
  const db = adminClient();
  const { data } = await db
    .from("questions")
    .select("id, body, status, is_public, created_at, user_id, profiles(full_name, email), lessons(id, title, course_id, courses(title)), answers(id, body, created_at, author_label)")
    .eq("status", status)
    .order("created_at", { ascending: status === "open" })
    .limit(100);
  const counts = await Promise.all(TABS.map(([k]) => db.from("questions").select("id", { count: "exact", head: true }).eq("status", k)));

  const qs: InboxQuestion[] = (data ?? []).map((q) => ({
    id: q.id, body: q.body, status: q.status, isPublic: q.is_public, createdAt: q.created_at,
    asker: { id: q.user_id, name: q.profiles?.full_name || q.profiles?.email?.split("@")[0] || "Deleted account", email: q.profiles?.email ?? null },
    lesson: { title: q.lessons?.title ?? "", courseTitle: q.lessons?.courses?.title ?? "", courseId: q.lessons?.course_id ?? "", lessonId: q.lessons?.id ?? "" },
    answers: [...(q.answers ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((a) => ({ id: a.id, body: a.body, createdAt: a.created_at, label: a.author_label })),
  }));

  return (
    <>
      <AdminHeader title="Q&A inbox">Students&rsquo; questions about lessons. Answers are signed &ldquo;Ministry Team&rdquo;.</AdminHeader>
      <nav aria-label="Question status" className="mb-6 flex flex-wrap gap-2">
        {TABS.map(([k, label], i) => (
          <Link key={k} href={`/admin/questions?status=${k}`} aria-current={k === status ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-bold ${k === status ? "bg-ink text-paper" : "border border-line hover:bg-cream"}`}>
            {label} <span className="tabular opacity-70">{counts[i]?.count ?? 0}</span>
          </Link>
        ))}
      </nav>
      <div className="grid gap-5">
        {qs.map((q) => <QuestionCard key={q.id} q={q} />)}
        {!qs.length && <p className="card p-8 text-center text-muted">{status === "open" ? "No questions waiting. 🎉" : "Nothing here yet."}</p>}
      </div>
    </>
  );
}
