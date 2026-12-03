"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { askQuestion } from "@/app/(student)/learn/actions";
import { Button } from "@/components/ui/button";

export type QA = {
  id: string;
  body: string;
  isPublic: boolean;
  isMine: boolean;
  status: string;
  createdAt: string;
  answers: { body: string; authorLabel: string; createdAt: string }[];
};

const date = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));

/** Ask the ministry + your own questions + questions the ministry made public (asker never shown). */
export function Questions({ lessonId, items }: { lessonId: string; items: QA[] }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await askQuestion({ lessonId, body });
            if (res.ok) {
              setBody("");
              setMsg({ ok: true, text: "Thank you. Your question was sent to the ministry. We'll email you when it's answered." });
              router.refresh();
            } else setMsg({ ok: false, text: res.error });
          });
        }}
        className="card p-5 sm:p-6"
      >
        <label htmlFor="ask" className="block text-[1.15rem] font-bold">Ask a question about this lesson</label>
        <p className="mt-1 text-[0.95rem] text-muted">Questions go privately to the ministry team. Some answers may be shared with other students, without your name.</p>
        <textarea id="ask" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={4000} required minLength={3}
          className="mt-3 block w-full resize-y rounded-2xl border border-line bg-paper px-4 py-3 text-[1.05rem] focus:border-ink focus:outline-none" />
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={pending || body.trim().length < 3}>{pending ? "Sending…" : "Send question"}</Button>
          {msg && <p role={msg.ok ? "status" : "alert"} className={`text-[0.95rem] ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>}
        </div>
      </form>

      {items.length > 0 && (
        <ul className="mt-6 space-y-4">
          {items.map((q) => (
            <li key={q.id} className="rounded-[1.25rem] border border-line bg-card p-5 sm:p-6">
              <p className="text-[0.9rem] font-bold text-muted">
                {q.isMine ? "Your question" : "A student asked"} · {date(q.createdAt)}
                {q.isMine && !q.answers.length && <span className="ml-2 rounded-full bg-gold/20 px-2 text-gold-deep">Waiting for an answer</span>}
              </p>
              <p className="mt-2 whitespace-pre-line text-[1.05rem]">{q.body}</p>
              {q.answers.map((a, i) => (
                <div key={i} className="mt-4 border-l-4 border-gold pl-4">
                  <p className="text-[0.9rem] font-bold text-gold-deep">{a.authorLabel} · {date(a.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-line">{a.body}</p>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
