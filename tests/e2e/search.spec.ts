import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

process.loadEnvFile(".env.local");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

test.use({ storageState: "tests/e2e/.auth/student.json" });

async function firstLesson(slug: string, locked = false) {
  let q = db.from("lessons").select("id, title, courses!inner(slug)").eq("courses.slug", slug).eq("published", true);
  if (locked) q = q.eq("is_free_preview", false); // free previews are viewable, so searchable
  const { data } = await q.order("position").limit(1).single();
  return data!;
}

test("search finds titles, and spoken words only in lessons the student has", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "data setup runs once");
  const owned = await firstLesson("the-life-of-faith");
  const locked = await firstLesson("shepherd-king", true);
  const tag = `zephyrine${Date.now().toString(36).replace(/\d/g, "")}`;
  await db.from("lesson_transcripts").upsert([
    { lesson_id: owned.id, transcript_text: `And so the word ${tag} reminds us that faith endures.` },
    { lesson_id: locked.id, transcript_text: `A hidden ${tag} teaching about the shepherd.` },
  ]);
  try {
    await page.goto("/search");
    await page.getByRole("searchbox").fill("faith");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/search\?q=faith/);
    await expect(page.getByRole("heading", { name: "Courses" })).toBeVisible();
    await expect(page.getByRole("link", { name: /The Life of Faith/ }).first()).toBeVisible();

    await page.goto(`/search?q=${tag}`);
    const lessons = page.getByRole("region", { name: "Lessons" });
    await expect(lessons.getByRole("link")).toHaveCount(1);
    const hit = lessons.getByRole("link", { name: new RegExp(owned.title) });
    await expect(hit.locator("mark")).toHaveText(tag);
    await expect(hit).toHaveAttribute("href", new RegExp(`/learn/the-life-of-faith/${owned.id}$`));
    await expect(page.getByText("hidden")).toHaveCount(0);

    await page.goto("/search?q=%3Cscript%3Exyzzy%3C%2Fscript%3E");
    await expect(page.getByText(/Nothing found for/)).toBeVisible();
  } finally {
    await db.from("lesson_transcripts").delete().in("lesson_id", [owned.id, locked.id]);
  }
});

test("search page fits the screen", async ({ page }) => {
  await page.goto("/search?q=faith");
  await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
