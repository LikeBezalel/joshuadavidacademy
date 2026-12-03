import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "flow runs once on desktop"));

test("admin builds a quiz; students see it only when quizzes are on, and get graded feedback", async ({ browser }) => {
  const { data: lesson } = await db.from("lessons").select("id, course_id, courses!inner(slug)").eq("courses.slug", "the-life-of-faith").order("position").limit(1).single();
  const { data: setting } = await db.from("app_settings").select("value").eq("key", "quizzes_enabled").single();
  const admin = await (await browser.newContext({ storageState: "tests/e2e/.auth/admin.json" })).newPage();
  const student = await (await browser.newContext({ storageState: "tests/e2e/.auth/student.json" })).newPage();
  const lessonUrl = `/learn/the-life-of-faith/${lesson!.id}`;
  try {
    await db.from("app_settings").update({ value: false }).eq("key", "quizzes_enabled");

    // Admin: build and publish a two-question quiz.
    await admin.goto(`/admin/courses/${lesson!.course_id}/lessons/${lesson!.id}`);
    const panel = admin.getByRole("region", { name: "Quiz" });
    await expect(panel.getByText("Quizzes are switched off")).toBeVisible();
    await panel.getByRole("button", { name: "Add a quiz" }).click();
    await panel.getByLabel("Question 1", { exact: true }).fill("What does Hebrews 11:1 call faith?");
    await panel.getByLabel("Answer A", { exact: true }).fill("A feeling");
    await panel.getByLabel("Answer B", { exact: true }).fill("The substance of things hoped for");
    await panel.getByLabel("Answer B is correct").check();
    await panel.getByLabel("Explanation").fill("Hebrews 11:1: faith is the substance of things hoped for.");
    await panel.getByRole("button", { name: "+ Add question" }).click();
    await panel.getByLabel("Question 2", { exact: true }).fill("Without faith it is impossible to…");
    await panel.getByLabel("Answer A", { exact: true }).nth(1).fill("please God");
    await panel.getByLabel("Answer B", { exact: true }).nth(1).fill("be busy");
    await panel.getByLabel("Show this quiz to students").check();
    await panel.getByRole("button", { name: "Save quiz" }).click();
    await expect(panel.getByRole("status").filter({ hasText: "Quiz saved." })).toBeVisible();
    await expect(panel.getByText(/2 questions · pass mark 70%/)).toBeVisible();

    // The answer key never reaches the student's page.
    await student.goto(lessonUrl);
    await expect(student.getByRole("heading", { name: "Check your understanding" })).toHaveCount(0);

    await db.from("app_settings").update({ value: true }).eq("key", "quizzes_enabled");
    await student.reload();
    const quiz = student.getByRole("region", { name: "Check your understanding" });
    await expect(quiz).toBeVisible();
    expect(await student.content()).not.toContain("Hebrews 11:1: faith is"); // explanation not sent before submitting
    const submit = quiz.getByRole("button", { name: "Check my answers" });
    await expect(submit).toBeDisabled();
    await quiz.getByText("A feeling").click(); // wrong
    await quiz.getByText("please God").click(); // right
    await submit.click();
    await expect(quiz.getByRole("heading", { name: /Not quite yet · 50%/ })).toBeFocused();
    await expect(quiz.getByText("Hebrews 11:1: faith is the substance of things hoped for.")).toBeVisible();
    await expect(quiz.getByText("Correct answer")).toHaveCount(2);

    await quiz.getByRole("button", { name: "Try again" }).click();
    await quiz.getByText("The substance of things hoped for").click();
    await quiz.getByText("please God").click();
    await quiz.getByRole("button", { name: "Check my answers" }).click();
    await expect(quiz.getByRole("heading", { name: /Well done · 100%/ })).toBeVisible();

    // Admin: a quiz with attempts can't be deleted (the button isn't offered).
    await admin.reload();
    await expect(panel.getByText(/2 attempts, 50% passed/)).toBeVisible();
    await panel.getByRole("button", { name: "Edit quiz" }).click();
    await expect(panel.getByRole("button", { name: "Delete quiz" })).toHaveCount(0);
  } finally {
    const { data: q } = await db.from("quizzes").select("id").eq("lesson_id", lesson!.id).maybeSingle();
    if (q) {
      await db.from("quiz_attempts").delete().eq("quiz_id", q.id);
      await db.from("quizzes").delete().eq("id", q.id);
    }
    await db.from("app_settings").update({ value: setting!.value }).eq("key", "quizzes_enabled");
  }
});
