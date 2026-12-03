"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { deleteQuiz, saveQuiz } from "@/app/admin/quizzes/actions";
import { Button } from "@/components/ui/button";
import { field, Panel, StatusPill } from "./ui";
import { useResult } from "./use-result";

export type EditorQuiz = {
  title: string;
  passPercent: number;
  published: boolean;
  questions: { id: string; prompt: string; explanation: string; options: { id: string; body: string; isCorrect: boolean }[] }[];
};

type DraftOption = { key: string; id?: string; body: string; correct: boolean };
type DraftQuestion = { key: string; id?: string; prompt: string; explanation: string; options: DraftOption[] };
type Draft = { title: string; pass: number; published: boolean; questions: DraftQuestion[] };

const LETTERS = "ABCDEF";
const key = () => crypto.randomUUID();
const blankQuestion = (): DraftQuestion => ({
  key: key(),
  prompt: "",
  explanation: "",
  options: [{ key: key(), body: "", correct: true }, { key: key(), body: "", correct: false }],
});
const toDraft = (q: EditorQuiz | null): Draft =>
  q
    ? {
        title: q.title,
        pass: q.passPercent,
        published: q.published,
        questions: q.questions.map((x) => ({ key: x.id, id: x.id, prompt: x.prompt, explanation: x.explanation, options: x.options.map((o) => ({ key: o.id, id: o.id, body: o.body, correct: o.isCorrect })) })),
      }
    : { title: "Check your understanding", pass: 70, published: false, questions: [blankQuestion()] };

/**
 * Optional multiple-choice quiz for a lesson (Q2: quizzes are off by default
 * academy-wide). The whole quiz is saved at once by save_quiz, which checks
 * every question has 2-6 answers and exactly one correct one.
 */
export function QuizPanel({ lessonId, quiz, attempts, enabled }: { lessonId: string; quiz: EditorQuiz | null; attempts: { count: number; passed: number }; enabled: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(quiz));
  const [dirty, setDirty] = useState(false);
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const update = (fn: (d: Draft) => Draft) => {
    setDraft(fn);
    setDirty(true);
  };
  const setQ = (qi: number, patch: Partial<DraftQuestion>) => update((d) => ({ ...d, questions: d.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) }));
  const move = (qi: number, by: number) =>
    update((d) => {
      const qs = [...d.questions];
      const [q] = qs.splice(qi, 1);
      qs.splice(qi + by, 0, q!);
      return { ...d, questions: qs };
    });

  const notice = !enabled && (
    <p className="mb-4 rounded-2xl bg-amber/15 px-4 py-3 text-[0.95rem]">
      Quizzes are switched off for the academy, so students won&rsquo;t see this yet. <Link href="/admin/settings" className="font-bold underline">Turn them on in Settings</Link>.
    </p>
  );

  if (!editing) {
    return (
      <Panel title="Quiz" id="quiz-h" actions={quiz && <StatusPill tone={quiz.published ? "ok" : "muted"}>{quiz.published ? "Published" : "Not published"}</StatusPill>}>
        {notice}
        {quiz ? (
          <>
            <p className="font-bold">{quiz.title}</p>
            <p className="mt-1 text-muted">
              {quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"} · pass mark {quiz.passPercent}%
              {attempts.count > 0 && ` · ${attempts.count} ${attempts.count === 1 ? "attempt" : "attempts"}, ${Math.round((100 * attempts.passed) / attempts.count)}% passed`}
            </p>
          </>
        ) : (
          <p className="text-muted">No quiz for this lesson. Quizzes are optional and never stop a student finishing the course.</p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => { setDraft(toDraft(quiz)); setDirty(false); setEditing(true); }}>{quiz ? "Edit quiz" : "Add a quiz"}</Button>
          {msg}
        </div>
      </Panel>
    );
  }

  return (
    <Panel title="Quiz" id="quiz-h">
      {notice}
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveQuiz(lessonId, {
              title: draft.title,
              pass_percent: draft.pass,
              published: draft.published,
              questions: draft.questions.map((q) => ({ id: q.id, prompt: q.prompt, explanation: q.explanation, options: q.options.map((o) => ({ id: o.id, body: o.body, is_correct: o.correct })) })),
            });
            if (!r.ok) return setMsg({ ok: false, text: r.error });
            setDirty(false);
            setEditing(false);
            setMsg({ ok: true, text: "Quiz saved." });
            router.refresh();
          });
        }}
      >
        {attempts.count > 0 && <p className="text-[0.95rem] text-muted">{attempts.count} {attempts.count === 1 ? "attempt has" : "attempts have"} been made. Changes apply to future attempts; keep each question&rsquo;s meaning the same.</p>}
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <div>
            <label htmlFor="quiz-title" className="font-bold">Title</label>
            <input id="quiz-title" className={field} value={draft.title} maxLength={200} onChange={(e) => update((d) => ({ ...d, title: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="quiz-pass" className="font-bold">Pass mark (%)</label>
            <input id="quiz-pass" type="number" min={1} max={100} required className={`${field} tabular`} value={draft.pass} onChange={(e) => update((d) => ({ ...d, pass: Number(e.target.value) }))} />
          </div>
        </div>

        <ol className="grid gap-4">
          {draft.questions.map((q, qi) => (
            <li key={q.key} className="rounded-2xl border border-line bg-paper p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`qq-${q.key}`} className="font-bold">Question {qi + 1}</label>
                <div className="flex flex-wrap gap-1">
                  <Button type="button" size="sm" variant="ghost" disabled={qi === 0} onClick={() => move(qi, -1)} aria-label={`Move question ${qi + 1} up`}>↑</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={qi === draft.questions.length - 1} onClick={() => move(qi, 1)} aria-label={`Move question ${qi + 1} down`}>↓</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => update((d) => ({ ...d, questions: d.questions.filter((_, i) => i !== qi) }))}>Remove</Button>
                </div>
              </div>
              <textarea id={`qq-${q.key}`} className={`${field} min-h-20 py-3`} value={q.prompt} maxLength={1000} required onChange={(e) => setQ(qi, { prompt: e.target.value })} placeholder="What does Hebrews 11:1 say faith is?" />

              <fieldset className="mt-4">
                <legend className="font-bold">Answers <span className="font-normal text-muted">(choose the correct one)</span></legend>
                <ul className="mt-2 grid gap-2">
                  {q.options.map((o, oi) => (
                    <li key={o.key} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${q.key}`}
                        checked={o.correct}
                        onChange={() => setQ(qi, { options: q.options.map((x, i) => ({ ...x, correct: i === oi })) })}
                        aria-label={`Answer ${LETTERS[oi]} is correct`}
                        className="size-5 shrink-0 accent-[var(--color-ink)]"
                      />
                      <input
                        className={`${field} mt-0 min-w-0 flex-1`}
                        value={o.body}
                        maxLength={500}
                        required
                        aria-label={`Answer ${LETTERS[oi]}`}
                        onChange={(e) => setQ(qi, { options: q.options.map((x, i) => (i === oi ? { ...x, body: e.target.value } : x)) })}
                      />
                      {q.options.length > 2 && (
                        <Button type="button" size="sm" variant="ghost" aria-label={`Remove answer ${LETTERS[oi]}`} onClick={() => {
                          const rest = q.options.filter((_, i) => i !== oi);
                          if (o.correct) rest[0] = { ...rest[0]!, correct: true };
                          setQ(qi, { options: rest });
                        }}>✕</Button>
                      )}
                    </li>
                  ))}
                </ul>
                {q.options.length < 6 && (
                  <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => setQ(qi, { options: [...q.options, { key: key(), body: "", correct: false }] })}>+ Add answer</Button>
                )}
              </fieldset>

              <label htmlFor={`qe-${q.key}`} className="mt-4 block font-bold">Explanation <span className="font-normal text-muted">(optional, shown after answering)</span></label>
              <textarea id={`qe-${q.key}`} className={`${field} min-h-16 py-3`} value={q.explanation} maxLength={2000} onChange={(e) => setQ(qi, { explanation: e.target.value })} />
            </li>
          ))}
        </ol>
        {draft.questions.length < 50 && (
          <div><Button type="button" variant="secondary" onClick={() => update((d) => ({ ...d, questions: [...d.questions, blankQuestion()] }))}>+ Add question</Button></div>
        )}

        <label className="flex items-center gap-3 font-bold">
          <input type="checkbox" className="size-5 accent-[var(--color-ink)]" checked={draft.published} onChange={(e) => update((d) => ({ ...d, published: e.target.checked }))} />
          Show this quiz to students
        </label>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save quiz"}</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => {
            if (dirty && !window.confirm("Discard your changes to this quiz?")) return;
            setDirty(false);
            setEditing(false);
          }}>Cancel</Button>
          {quiz && attempts.count === 0 && (
            <Button type="button" variant="ghost" className="text-danger" disabled={busy} onClick={() => {
              if (!window.confirm("Delete this quiz? This can't be undone.")) return;
              start(async () => {
                const r = await deleteQuiz(lessonId);
                if (!r.ok) return setMsg({ ok: false, text: r.error });
                setDirty(false);
                setEditing(false);
                setMsg({ ok: true, text: "Quiz deleted." });
                router.refresh();
              });
            }}>Delete quiz</Button>
          )}
          {msg}
        </div>
      </form>
    </Panel>
  );
}
