"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { submitQuiz, type QuizResult } from "@/app/(student)/learn/actions";
import type { StudentQuiz } from "@/lib/data/learn";
import { Button } from "@/components/ui/button";

const LETTERS = "ABCDEF";

/**
 * "Check your understanding": optional, never gates progress. Answers are
 * graded on the server; the correct answers and explanations appear only
 * after a complete attempt.
 */
export function Quiz({ quiz }: { quiz: StudentQuiz }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const resultRef = useRef<HTMLHeadingElement>(null);
  const answered = quiz.questions.filter((q) => answers[q.id]).length;
  const done = answered === quiz.questions.length;

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const byQ = new Map(result?.results.map((r) => [r.questionId, r]));

  return (
    <div className="card p-5 sm:p-8">
      {result ? (
        <div className={`mb-8 rounded-3xl p-6 ${result.passed ? "bg-success/10" : "bg-amber/15"}`}>
          <h3 ref={resultRef} tabIndex={-1} className="text-[1.6rem] font-extrabold outline-none">
            {result.passed ? "Well done" : "Not quite yet"} · <span className="tabular">{result.scorePercent}%</span>
          </h3>
          <p className="mt-1 text-ink-soft">
            {result.passed
              ? "You passed. Look over any you missed below."
              : `The pass mark is ${quiz.passPercent}%. Read the notes below, then try again whenever you're ready.`}
          </p>
          <Button type="button" variant="secondary" className="mt-4" onClick={() => { setResult(null); setAnswers({}); setError(null); }}>Try again</Button>
        </div>
      ) : (
        quiz.last && (
          <p className="mb-6 text-muted">
            Your last score: <span className="tabular font-bold text-ink">{quiz.last.scorePercent}%</span>
            {quiz.last.passed ? " · passed" : ""}
            {quiz.best !== null && quiz.best > quiz.last.scorePercent && <> · best <span className="tabular font-bold text-ink">{quiz.best}%</span></>}
          </p>
        )
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!done || result) return;
          setError(null);
          start(async () => {
            const r = await submitQuiz({ quizId: quiz.id, answers });
            if (r.ok) setResult(r.result);
            else setError(r.error);
          });
        }}
      >
        <ol className="grid gap-8">
          {quiz.questions.map((q, qi) => {
            const r = byQ.get(q.id);
            return (
              <li key={q.id}>
                <fieldset disabled={!!result || pending}>
                  <legend className="text-[1.2rem] leading-snug font-bold">
                    <span className="mr-2 tabular text-muted">{qi + 1}.</span>
                    {q.prompt}
                  </legend>
                  <div className="mt-3 grid gap-2">
                    {q.options.map((o, oi) => {
                      const chosen = answers[q.id] === o.id;
                      const isCorrect = r?.correctOptionId === o.id;
                      const wrongPick = r && chosen && !r.correct;
                      const tone = r
                        ? isCorrect
                          ? "border-success bg-success/8"
                          : wrongPick
                            ? "border-danger bg-danger/6"
                            : "border-line opacity-70"
                        : chosen
                          ? "border-ink bg-paper ring-1 ring-ink"
                          : "border-line bg-paper hover:border-ink/40";
                      return (
                        <label key={o.id} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold ${tone}`}>
                          <input type="radio" name={q.id} value={o.id} checked={chosen} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} className="sr-only" />
                          <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full font-display text-[0.95rem] font-bold ${chosen ? "bg-ink text-paper" : "bg-black/6"}`}>{LETTERS[oi]}</span>
                          <span className="flex-1">{o.body}</span>
                          {r && isCorrect && <span className="font-bold text-success">✓<span className="sr-only"> Correct answer</span></span>}
                          {wrongPick && <span className="font-bold text-danger">✕<span className="sr-only"> Your answer</span></span>}
                        </label>
                      );
                    })}
                  </div>
                  {r && (
                    <p className={`mt-3 font-bold ${r.correct ? "text-success" : "text-danger"}`}>{r.correct ? "Correct." : "Not this time."}</p>
                  )}
                  {r?.explanation && <p className="mt-1 text-ink-soft">{r.explanation}</p>}
                </fieldset>
              </li>
            );
          })}
        </ol>
        {!result && (
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={!done || pending}>{pending ? "Checking…" : "Check my answers"}</Button>
            <p className="text-muted" aria-live="polite">{answered} of {quiz.questions.length} answered</p>
          </div>
        )}
        {error && <p role="alert" className="mt-4 font-bold text-danger">{error}</p>}
      </form>
    </div>
  );
}
