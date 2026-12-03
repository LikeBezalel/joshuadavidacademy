"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addAdmin, answerQuestion, editAnswer, grantAccess, removeAdmin, revokeAccess, setQuestionState } from "@/app/admin/people/actions";
import { Button } from "@/components/ui/button";
import { Field, field, StatusPill } from "./ui";
import { useResult } from "./use-result";

export function GrantAccessForm({ courses, email: fixedEmail }: { courses: { id: string; title: string }[]; email?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [source, setSource] = useState<"complimentary" | "scholarship">("complimentary");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await grantAccess({ email, courseId, source, note });
        if (!r.ok) return setMsg({ ok: false, text: r.error });
        setMsg({ ok: true, text: r.data?.result === "already_has_access" ? "They already have access to that course." : "Access granted. They'll get an email." });
        if (!fixedEmail) setEmail("");
        setNote("");
        router.refresh();
      });
    }}>
      <div className="grid gap-4 md:grid-cols-2">
        {!fixedEmail && (
          <Field label="Email" htmlFor="g-email" hint="If they don't have an account yet, one is created; they sign in with an emailed code.">
            <input id="g-email" type="email" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Field>
        )}
        <Field label="Course" htmlFor="g-course">
          <select id="g-course" className={field} value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </Field>
        <Field label="Type" htmlFor="g-source">
          <select id="g-source" className={field} value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
            <option value="complimentary">Complimentary</option>
            <option value="scholarship">Scholarship</option>
          </select>
        </Field>
        <Field label="Note (optional, admins only)" htmlFor="g-note">
          <input id="g-note" className={field} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Conference speaker" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4"><Button type="submit" disabled={pending || !courseId}>{pending ? "Granting…" : "Grant access"}</Button>{msg}</div>
    </form>
  );
}

export function RevokeButton({ enrollmentId, courseTitle }: { enrollmentId: string; courseTitle: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        const note = window.prompt(`Remove access to “${courseTitle}”? Optional note for the record:`);
        if (note === null) return;
        start(async () => { const r = await revokeAccess(enrollmentId, note); if (!r.ok) setMsg({ ok: false, text: r.error }); router.refresh(); });
      }}>Remove access</Button>
      {msg}
    </span>
  );
}

export function AddAdminForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (!window.confirm(`Make ${email} an administrator? They'll be able to change courses, access and settings.`)) return;
      start(async () => { const r = await addAdmin(email); setMsg(r.ok ? { ok: true, text: "Administrator added." } : { ok: false, text: r.error }); if (r.ok) setEmail(""); router.refresh(); });
    }}>
      <div className="min-w-64 flex-1"><Field label="Email" htmlFor="a-email"><input id="a-email" type="email" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field></div>
      <Button type="submit" disabled={pending}>Add administrator</Button>
      <div className="w-full">{msg}</div>
    </form>
  );
}

export function RemoveAdminButton({ userId, label, self }: { userId: string; label: string; self: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        if (!window.confirm(self ? "Remove your own administrator access? You'll go back to the student view." : `Remove administrator access for ${label}?`)) return;
        start(async () => { const r = await removeAdmin(userId); if (!r.ok) return setMsg({ ok: false, text: r.error }); if (self) router.push("/home"); else router.refresh(); });
      }}>Remove</Button>
      {msg}
    </span>
  );
}

export type InboxQuestion = {
  id: string; body: string; status: "open" | "answered" | "closed"; isPublic: boolean; createdAt: string;
  asker: { id: string | null; name: string; email: string | null };
  lesson: { title: string; courseTitle: string; courseId: string; lessonId: string };
  answers: { id: string; body: string; createdAt: string; label: string }[];
};

export function QuestionCard({ q }: { q: InboxQuestion }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pub, setPub] = useState(q.isPublic);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const when = (s: string) => new Date(s).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
  return (
    <article className="card p-5 sm:p-6" aria-labelledby={`q-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-[0.95rem] text-muted">
        <Link href={`/admin/courses/${q.lesson.courseId}/lessons/${q.lesson.lessonId}`} className="font-bold text-ink hover:underline">{q.lesson.courseTitle} · {q.lesson.title}</Link>
        <span>·</span><time dateTime={q.createdAt}>{when(q.createdAt)}</time>
        <StatusPill tone={q.status === "open" ? "warn" : q.status === "answered" ? "ok" : "muted"}>{q.status}</StatusPill>
        {q.isPublic && <StatusPill tone="gold">Shared with class</StatusPill>}
      </div>
      <p id={`q-${q.id}`} className="mt-3 text-[1.15rem] whitespace-pre-line">{q.body}</p>
      <p className="mt-2 text-[0.95rem] text-muted">
        From {q.asker.id ? <Link className="underline" href={`/admin/students/${q.asker.id}`}>{q.asker.name}</Link> : q.asker.name}
        {q.asker.email && ` (${q.asker.email})`}
      </p>

      {q.answers.map((a) => (
        <div key={a.id} className="mt-4 rounded-2xl bg-cream/70 p-4">
          <p className="text-[0.9rem] font-bold text-muted">{a.label} · {when(a.createdAt)}</p>
          {editing === a.id ? (
            <form className="mt-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await editAnswer(a.id, editText); if (!r.ok) setMsg({ ok: false, text: r.error }); setEditing(null); router.refresh(); }); }}>
              <label className="sr-only" htmlFor={`ea-${a.id}`}>Edit answer</label>
              <textarea id={`ea-${a.id}`} className={`${field} min-h-28 py-3`} value={editText} onChange={(e) => setEditText(e.target.value)} />
              <div className="flex gap-2"><Button size="sm" type="submit" disabled={pending}>Save</Button><Button size="sm" variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel</Button></div>
            </form>
          ) : (
            <>
              <p className="mt-1 whitespace-pre-line">{a.body}</p>
              <Button size="sm" variant="ghost" className="mt-2 -ml-3" onClick={() => { setEditing(a.id); setEditText(a.body); }}>Edit answer</Button>
            </>
          )}
        </div>
      ))}

      {q.status !== "closed" && (
        <form className="mt-5 grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          start(async () => { const r = await answerQuestion({ questionId: q.id, body: text, isPublic: pub }); setMsg(r.ok ? { ok: true, text: "Answer posted. The student gets an email." } : { ok: false, text: r.error }); if (r.ok) setText(""); router.refresh(); });
        }}>
          <label htmlFor={`a-${q.id}`} className="font-bold">{q.answers.length ? "Add to the answer" : "Answer"}</label>
          <textarea id={`a-${q.id}`} className={`${field} min-h-32 py-3`} value={text} maxLength={10000} onChange={(e) => setText(e.target.value)} />
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 accent-[var(--color-ink)]" checked={pub} onChange={(e) => setPub(e.target.checked)} />
            <span>Share with the class <span className="block text-[0.9rem] text-muted">Other students in this lesson see the question and answer, without the asker&rsquo;s name.</span></span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending || !text.trim()}>Post answer</Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await setQuestionState(q.id, { status: "closed" }); if (!r.ok) setMsg({ ok: false, text: r.error }); router.refresh(); })}>{q.answers.length ? "Close" : "Close without answering"}</Button>
          </div>
        </form>
      )}
      {q.status === "closed" && (
        <Button className="mt-4" variant="ghost" disabled={pending} onClick={() => start(async () => { await setQuestionState(q.id, { status: "open" }); router.refresh(); })}>Reopen</Button>
      )}
      {q.status === "answered" && (
        <Button className="mt-2" size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { await setQuestionState(q.id, { isPublic: !q.isPublic }); router.refresh(); })}>
          {q.isPublic ? "Stop sharing with class" : "Share with class"}
        </Button>
      )}
      <div className="mt-3">{msg}</div>
    </article>
  );
}
