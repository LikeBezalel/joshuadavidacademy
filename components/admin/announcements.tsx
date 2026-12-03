"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createAnnouncement, deleteAnnouncement, previewAnnouncement, sendAnnouncement, sendTestAnnouncement, updateAnnouncement } from "@/app/admin/announcements/actions";
import { Field, field } from "@/components/admin/ui";
import { useResult } from "@/components/admin/use-result";
import { Button } from "@/components/ui/button";

type Course = { id: string; title: string };
type Draft = { id?: string; subject: string; body: string; courseId: string | null };

/** Compose / edit a draft, preview it as the email, then send. */
export function AnnouncementComposer({ draft, courses, recipients }: { draft: Draft; courses: Course[]; recipients: number }) {
  const router = useRouter();
  const [d, setD] = useState(draft);
  const [html, setHtml] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const set = (patch: Partial<Draft>) => { setD({ ...d, ...patch }); setDirty(true); setHtml(null); };
  const input = { subject: d.subject, body: d.body, courseId: d.courseId };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        className="grid content-start gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            if (!d.id) {
              const r = await createAnnouncement(input);
              if (!r.ok) setMsg({ ok: false, text: r.error });
              return;
            }
            const r = await updateAnnouncement(d.id, input);
            setMsg(r.ok ? { ok: true, text: "Draft saved." } : { ok: false, text: r.error });
            if (r.ok) { setDirty(false); router.refresh(); }
          });
        }}
      >
        <Field label="Subject" htmlFor="an-subject">
          <input id="an-subject" className={field} value={d.subject} maxLength={200} required onChange={(e) => set({ subject: e.target.value })} />
        </Field>
        <Field label="Message" htmlFor="an-body" hint="Plain text. Leave a blank line between paragraphs.">
          <textarea id="an-body" className={`${field} min-h-64 py-3 leading-relaxed`} value={d.body} maxLength={20000} required onChange={(e) => set({ body: e.target.value })} />
        </Field>
        <Field label="Link to a course (optional)" htmlFor="an-course" hint="Adds a button to the course page.">
          <select id="an-course" className={field} value={d.courseId ?? ""} onChange={(e) => set({ courseId: e.target.value || null })}>
            <option value="">No link</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending || (!!d.id && !dirty)}>{d.id ? "Save draft" : "Create draft"}</Button>
          <Button type="button" variant="secondary" disabled={pending || !d.subject.trim() || !d.body.trim()} onClick={() => start(async () => {
            const r = await previewAnnouncement(input);
            if (r.ok) setHtml(r.data ?? null); else setMsg({ ok: false, text: r.error });
          })}>Preview</Button>
          {d.id && (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => {
              if (window.confirm("Delete this draft?")) start(async () => { const r = await deleteAnnouncement(d.id!); if (!r.ok) setMsg({ ok: false, text: r.error }); });
            }}>Delete draft</Button>
          )}
        </div>
        {msg}

        {d.id && (
          <div className="grid gap-3 rounded-[var(--radius-card)] bg-paper p-5 ring-1 ring-line">
            <p className="font-bold">Ready to send?</p>
            <p className="text-muted">Send yourself a test first. Then it goes to the {recipients} {recipients === 1 ? "student who has" : "students who have"} chosen to hear about new courses. Sending can&rsquo;t be undone.</p>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="secondary" disabled={pending || dirty} onClick={() => start(async () => {
                const r = await sendTestAnnouncement(d.id!);
                setMsg(r.ok ? { ok: true, text: `Test sent to ${r.data}.` } : { ok: false, text: r.error });
              })}>Send me a test</Button>
              <Button type="button" disabled={pending || dirty || recipients === 0} onClick={() => {
                if (!window.confirm(`Send “${d.subject}” to ${recipients} ${recipients === 1 ? "student" : "students"} now?`)) return;
                start(async () => {
                  const r = await sendAnnouncement(d.id!);
                  setMsg(r.ok ? { ok: true, text: `Sending to ${r.data} ${r.data === 1 ? "student" : "students"}.` } : { ok: false, text: r.error });
                  if (r.ok) router.refresh();
                });
              }}>Send to {recipients} {recipients === 1 ? "student" : "students"}</Button>
            </div>
            {dirty && <p className="text-[0.95rem] text-muted">Save your changes before sending.</p>}
          </div>
        )}
      </form>

      <div className="min-w-0">
        <p className="mb-2 font-bold">Preview</p>
        {html ? (
          <iframe title="Email preview" sandbox="" srcDoc={html} className="h-[42rem] w-full rounded-[var(--radius-card)] bg-white ring-1 ring-line" />
        ) : (
          <div className="grid h-64 place-items-center rounded-[var(--radius-card)] bg-paper p-6 text-center text-muted ring-1 ring-line">Choose Preview to see the email as students will.</div>
        )}
      </div>
    </div>
  );
}
