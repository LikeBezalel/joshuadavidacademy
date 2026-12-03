"use server";

import { z } from "zod";
import { requireUserForAction } from "@/lib/auth";
import { getListenLesson, type ListenLesson } from "@/lib/data/learn";

const Input = z.object({ course: z.string().regex(/^[a-z0-9-]{1,120}$/), lessonId: z.uuid() });

/**
 * Loads a lesson into the persistent turntable player (prev/next, lock-screen
 * "next track", or refreshing an expired signed audio URL). Same access rule
 * as the lesson page.
 */
export async function loadListenLesson(input: { course: string; lessonId: string }): Promise<ListenLesson | null> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return null;
  const user = await requireUserForAction();
  const res = await getListenLesson(parsed.data.course, parsed.data.lessonId, user.id);
  return res?.lesson ?? null;
}
