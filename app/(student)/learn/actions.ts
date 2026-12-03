"use server";

import { z } from "zod";
import { AuthError, requireUserForAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { kickOutbox } from "@/lib/email/kick";

export type ActionResult = { ok: true } | { ok: false; error: string };

const Reflection = z.object({ questionId: z.uuid(), response: z.string().max(10000) });

/** Private reflection answers (RLS: own rows, on lessons the student can view). Empty = delete. */
export async function saveReflection(input: { questionId: string; response: string }): Promise<ActionResult> {
  const parsed = Reflection.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That answer is too long (10,000 characters max)." };
  try {
    const user = await requireUserForAction();
    const supabase = await createClient();
    const text = parsed.data.response.trim();
    const { questionId } = parsed.data;
    const fail = { ok: false as const, error: "We couldn't save your answer. Please try again." };
    if (!text) {
      const { error } = await supabase.from("reflection_responses").delete().eq("user_id", user.id).eq("question_id", questionId);
      return error ? fail : { ok: true };
    }
    // Students may only UPDATE the response column (column grant), so no upsert:
    // update the existing answer, else insert; a parallel first save that loses
    // the insert race (23505) falls back to the update.
    const update = () => supabase.from("reflection_responses").update({ response: text }).eq("user_id", user.id).eq("question_id", questionId).select("id");
    const { data: updated, error: ue } = await update();
    if (ue) return fail;
    if (!updated?.length) {
      const { error: ie } = await supabase.from("reflection_responses").insert({ user_id: user.id, question_id: questionId, response: text });
      if (ie?.code === "23505") {
        const { error: re } = await update();
        if (re) return fail;
      } else if (ie) return fail;
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: "Your session ended. Please sign in again." };
    throw e;
  }
}

const Question = z.object({ lessonId: z.uuid(), body: z.string().trim().min(3).max(4000) });

/**
 * Ask the ministry a question about a lesson. Private by default (RLS forces
 * is_public=false, status=open); the database rate-limits (5/hour, 20/day)
 * and queues the "new question" email to admins.
 */
export async function askQuestion(input: { lessonId: string; body: string }): Promise<ActionResult> {
  const parsed = Question.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please write a question between 3 and 4,000 characters." };
  try {
    const user = await requireUserForAction();
    const supabase = await createClient();
    const { error } = await supabase.from("questions").insert({ lesson_id: parsed.data.lessonId, user_id: user.id, body: parsed.data.body });
    if (error) {
      if (error.message.includes("question_rate_limited")) return { ok: false, error: "You've asked several questions recently. Please wait a little while before asking another." };
      return { ok: false, error: "We couldn't send your question. Please try again." };
    }
    kickOutbox(); // notify administrators
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: "Your session ended. Please sign in again." };
    throw e;
  }
}

const QuizAnswers = z.object({ quizId: z.uuid(), answers: z.record(z.uuid(), z.uuid()) });

export type QuizResult = {
  scorePercent: number;
  passed: boolean;
  results: { questionId: string; chosenOptionId: string | null; correct: boolean; correctOptionId: string | null; explanation: string | null }[];
};

/**
 * Submit a quiz. Graded in the database (submit_quiz_attempt): the answer key
 * and explanations only come back after a complete attempt, and attempts are
 * rate-limited (5 a minute).
 */
export async function submitQuiz(input: { quizId: string; answers: Record<string, string> }): Promise<{ ok: true; result: QuizResult } | { ok: false; error: string }> {
  const parsed = QuizAnswers.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please answer every question." };
  try {
    await requireUserForAction();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_quiz_attempt", { p_quiz: parsed.data.quizId, p_answers: parsed.data.answers });
    if (error) {
      if (error.message.includes("quiz_rate_limited")) return { ok: false, error: "That's a lot of tries in a short time. Please wait a minute, then try again." };
      if (error.message.includes("incomplete_attempt")) return { ok: false, error: "Please answer every question." };
      if (error.code === "42501") return { ok: false, error: "This quiz isn't available right now." };
      return { ok: false, error: "We couldn't check your answers. Please try again." };
    }
    const d = data as { score_percent: number; passed: boolean; results: { question_id: string; chosen_option_id: string | null; correct: boolean; correct_option_id: string | null; explanation: string | null }[] };
    return {
      ok: true,
      result: {
        scorePercent: d.score_percent,
        passed: d.passed,
        results: d.results.map((r) => ({ questionId: r.question_id, chosenOptionId: r.chosen_option_id, correct: r.correct, correctOptionId: r.correct_option_id, explanation: r.explanation })),
      },
    };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: "Your session ended. Please sign in again." };
    throw e;
  }
}
