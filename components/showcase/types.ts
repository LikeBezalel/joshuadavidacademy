import type { BookInfo } from "./book-3d";

export type Access = "none" | "active" | "paused";

/** One course as the showcase needs it (serializable; formatted on the server). */
export type StageCourse = BookInfo & {
  id: string;
  lessonCount: number;
  runtime: string | null;
  price: string;
  previewLessonId: string | null;
  access: Access;
  featured: boolean;
};
