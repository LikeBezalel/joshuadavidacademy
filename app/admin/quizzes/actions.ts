"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, dbMessage, type AdminResult } from "@/lib/admin";
import type { Json } from "@/lib/database.types";

const Id = z.uuid();
const Option = z.object({ id: Id.optional(), body: z.string().max(500), is_correct: z.boolean() });
const Question = z.object({ id: Id.optional(), prompt: z.string().max(1000), explanation: z.string().max(2000), options: z.array(Option).max(6) });
const Quiz = z.object({
  title: z.string().trim().max(200),
  pass_percent: z.number().int().min(1, "The pass mark must be between 1% and 100%.").max(100, "The pass mark must be between 1% and 100%."),
  published: z.boolean(),
  questions: z.array(Question).max(50, "A quiz can have up to 50 questions."),
});
export type QuizInput = z.input<typeof Quiz>;

/** Messages for save_quiz's validation errors; `details` carries the question number. */
function quizMessage(error: { message?: string; code?: string; details?: string | null }) {
  const n = error.details ? `Question ${error.details}: ` : "";
  const m = error.message ?? "";
  if (m.includes("quiz_question_prompt")) return `${n}write the question.`;
  if (m.includes("quiz_question_options")) return `${n}give 2 to 6 answers.`;
  if (m.includes("quiz_question_correct")) return `${n}mark exactly one answer as correct.`;
  if (m.includes("quiz_option_body")) return `${n}fill in every answer, or remove the empty one.`;
  if (m.includes("quiz_empty")) return "Add at least one question before publishing.";
  if (m.includes("quiz_too_many_questions")) return "A quiz can have up to 50 questions.";
  if (m.includes("quiz_has_attempts")) return "Students have already taken this quiz, so it can't be deleted. Unpublish it instead.";
  if (m.includes("lesson_not_found")) return "That lesson no longer exists.";
  return dbMessage(error);
}

async function revalidateLesson(db: Parameters<Parameters<typeof adminAction>[0]>[0]["db"], lessonId: string) {
  const { data } = await db.from("lessons").select("course_id").eq("id", lessonId).maybeSingle();
  if (data) revalidatePath(`/admin/courses/${data.course_id}/lessons/${lessonId}`);
}

export async function saveQuiz(lessonId: string, input: QuizInput): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success) return { ok: false, error: "Unknown lesson." };
  const p = Quiz.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Please check the quiz." };
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("save_quiz", { p_actor: actor.id, p_lesson: lessonId, p_quiz: p.data as unknown as Json });
    if (error) return { ok: false, error: quizMessage(error) };
    await revalidateLesson(db, lessonId);
    return { ok: true, data: undefined };
  });
}

export async function deleteQuiz(lessonId: string): Promise<AdminResult> {
  if (!Id.safeParse(lessonId).success) return { ok: false, error: "Unknown lesson." };
  return adminAction(async ({ actor, db }) => {
    const { error } = await db.rpc("delete_quiz", { p_actor: actor.id, p_lesson: lessonId });
    if (error) return { ok: false, error: quizMessage(error) };
    await revalidateLesson(db, lessonId);
    return { ok: true, data: undefined };
  });
}
