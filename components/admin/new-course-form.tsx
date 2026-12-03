"use client";

import { useState, useTransition } from "react";
import { createCourse } from "@/app/admin/courses/actions";
import { Button } from "@/components/ui/button";

export function NewCourseForm() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <Button onClick={() => setOpen(true)}>New course</Button>;
  return (
    <form
      action={(fd) => start(async () => { const r = await createCourse(fd); if (r && !r.ok) setError(r.error); })}
      className="flex flex-wrap items-start gap-3"
    >
      <label htmlFor="new-course" className="sr-only">Course title</label>
      <input id="new-course" name="title" required maxLength={200} autoFocus placeholder="Course title"
        className="min-h-12 w-72 rounded-full border border-line bg-card px-5 focus:border-ink focus:outline-none" />
      <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create draft"}</Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      {error && <p role="alert" className="w-full text-danger">{error}</p>}
    </form>
  );
}
