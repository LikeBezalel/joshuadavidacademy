import type { BookData } from "@/components/course/book";
import type { LibraryCourse } from "./student";

export function toBook(c: LibraryCourse): BookData {
  return { slug: c.slug, title: c.title, theme: c.theme, imageUrl: c.imageUrl, href: `/learn/${c.slug}`, progress: c.progress, subtitle: c.subtitle ?? undefined };
}
