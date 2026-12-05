"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { coverUploadUrl, createLesson, deleteCourse, reorderLessons, setCourseStatus, setCover, updateCourse, type CoverKind } from "@/app/admin/courses/actions";
import { CourseArt, type CoverTheme } from "@/components/course/course-art";
import { Button } from "@/components/ui/button";
import { getBrowserClient } from "@/lib/supabase/browser";
import { clock } from "@/lib/format";
import { courseColor, onColor } from "@/lib/course-identity";
import { suggestColor } from "@/lib/cover-color";
import { Field, field, Panel, StatusPill } from "./ui";
import { useResult } from "./use-result";

export type EditorCourse = {
  id: string; slug: string; title: string; subtitle: string; description: string; price: string;
  theme: CoverTheme; featured: boolean; status: "draft" | "published" | "archived"; imageUrl: string | null; students: number;
  brandColor: string; spineUrl: string | null; backUrl: string | null;
};
export type EditorLesson = { id: string; title: string; published: boolean; preview: boolean; duration: number | null; video: string; hasAudio: boolean };

const THEMES: CoverTheme[] = ["gold", "rose", "sage", "olive", "dusk"];

export function CourseDetails({ course }: { course: EditorCourse }) {
  const router = useRouter();
  const [v, setV] = useState(course);
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const set = <K extends keyof EditorCourse>(k: K, val: EditorCourse[K]) => setV((s) => ({ ...s, [k]: val }));
  return (
    <Panel title="Details" id="details-h">
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await updateCourse({ id: v.id, title: v.title, slug: v.slug, subtitle: v.subtitle, description: v.description, price: v.price, cover_theme: v.theme, is_featured: v.featured, brand_color: v.brandColor });
            setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          });
        }}
      >
        <Field label="Title" htmlFor="c-title"><input id="c-title" className={field} value={v.title} maxLength={200} required onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Web address" htmlFor="c-slug" hint={<>joshuadavidacademy.com/courses/<strong>{v.slug || "…"}</strong>{course.students > 0 && " — changing it breaks links people have saved."}</>}>
          <input id="c-slug" className={field} value={v.slug} maxLength={80} required pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={(e) => set("slug", e.target.value.toLowerCase())} />
        </Field>
        <Field label="Subtitle" htmlFor="c-sub"><input id="c-sub" className={field} value={v.subtitle} maxLength={300} onChange={(e) => set("subtitle", e.target.value)} /></Field>
        <Field label="Description" htmlFor="c-desc" hint="Shown on the course page. Line breaks are kept.">
          <textarea id="c-desc" className={`${field} min-h-40 py-3`} value={v.description} maxLength={10000} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Price (USD)" htmlFor="c-price" hint="One-time purchase, lifetime access. At least $1 to publish.">
            <input id="c-price" className={field} inputMode="decimal" value={v.price} required onChange={(e) => set("price", e.target.value)} />
          </Field>
          <div className="flex items-end">
            <label className="flex min-h-12 items-center gap-3 font-bold">
              <input type="checkbox" className="size-5 accent-[var(--color-ink)]" checked={v.featured} onChange={(e) => set("featured", e.target.checked)} />
              Featured (shown on the conference page)
            </label>
          </div>
        </div>
        <fieldset>
          <legend className="font-bold">Generated cover colors</legend>
          <p className="text-[0.95rem] text-muted">Used when no cover image is uploaded, and for the turntable and course page backgrounds.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {THEMES.map((t) => (
              <label key={t} className={`cursor-pointer overflow-hidden rounded-xl ring-offset-2 ${v.theme === t ? "ring-3 ring-ink" : "ring-1 ring-line"}`}>
                <input type="radio" name="theme" value={t} checked={v.theme === t} onChange={() => set("theme", t)} className="sr-only" />
                <span className="sr-only">{t}</span>
                <CourseArt title="" slug={v.slug} theme={t} showTitle={false} className="h-20 w-16" />
              </label>
            ))}
          </div>
        </fieldset>
        <SignatureColor course={course} value={v.brandColor} theme={v.theme} onChange={(c) => set("brandColor", c)} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button>
          {msg}
        </div>
      </form>
    </Panel>
  );
}

function SignatureColor({ course, value, theme, onChange }: { course: EditorCourse; value: string; theme: CoverTheme; onChange: (c: string) => void }) {
  const [note, setNote] = useState<string | null>(null);
  const shown = courseColor(value || null, theme);
  const ink = onColor(shown);
  return (
    <fieldset>
      <legend className="font-bold">Signature colour</legend>
      <p className="text-[0.95rem] text-muted">The full-screen background behind the book on the course page. Leave empty to follow the cover colors above.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="relative size-12 cursor-pointer overflow-hidden rounded-xl ring-1 ring-line" style={{ background: shown }}>
          <span className="sr-only">Choose signature colour</span>
          <input type="color" value={shown} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        <input aria-label="Signature colour (hex)" className={`${field} w-36 font-mono`} placeholder="#52241a" value={value} maxLength={7}
          onChange={(e) => onChange(e.target.value.trim().toLowerCase())} />
        {course.imageUrl && (
          <Button type="button" variant="secondary" onClick={async () => {
            const c = await suggestColor(course.imageUrl!);
            if (c) { onChange(c); setNote(null); } else setNote("Couldn't read the cover. Pick a colour instead.");
          }}>Pick from cover</Button>
        )}
        {value && <Button type="button" variant="ghost" onClick={() => onChange("")}>Clear</Button>}
      </div>
      <div className="mt-3 inline-flex items-center gap-3 rounded-xl px-4 py-2 text-[0.9rem] font-bold" style={{ background: shown, color: ink.text }}>
        Preview of text on this colour
      </div>
      {note && <p className="mt-2 text-[0.95rem] text-muted">{note}</p>}
    </fieldset>
  );
}

const SLOTS: { kind: CoverKind; label: string; hint: string; aspect: string; width: string }[] = [
  { kind: "front", label: "Front cover", hint: "Portrait 2:3 works best (e.g. 1600×2400). Shown exactly as designed. Without an image, the generated cover is used.", aspect: "aspect-[2/3]", width: "w-32" },
  { kind: "spine", label: "Spine (optional)", hint: "A tall, thin strip from the book's spine. Without one, a spine is drawn from the colours.", aspect: "aspect-[1/12]", width: "w-6" },
  { kind: "back", label: "Back cover (optional)", hint: "Shown when visitors choose “Read the back”. Without one, the description is used.", aspect: "aspect-[2/3]", width: "w-32" },
];

export function CoverUpload({ course }: { course: EditorCourse }) {
  return (
    <Panel title="Cover" id="cover-h">
      <div className="grid gap-6">
        {SLOTS.map((s) => <CoverSlot key={s.kind} course={course} slot={s} />)}
      </div>
    </Panel>
  );
}

function CoverSlot({ course, slot }: { course: EditorCourse; slot: (typeof SLOTS)[number] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [setMsg, msg] = useResult();
  const url = slot.kind === "front" ? course.imageUrl : slot.kind === "spine" ? course.spineUrl : course.backUrl;
  const id = `cover-file-${slot.kind}`;
  async function upload(file: File) {
    if (file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: "Images must be under 10 MB." });
    setBusy(true);
    setMsg(null);
    const start = await coverUploadUrl(course.id, file.type);
    if (!start.ok || !start.data) {
      setBusy(false);
      return setMsg({ ok: false, text: start.ok ? "Couldn't start the upload." : start.error });
    }
    const { error } = await getBrowserClient().storage.from("covers").uploadToSignedUrl(start.data.path, start.data.token, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return setMsg({ ok: false, text: "The upload failed. Please try again." });
    }
    const r = await setCover(course.id, start.data.path, slot.kind);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Image updated." } : { ok: false, text: r.error });
    router.refresh();
  }
  return (
    <div className="flex flex-wrap items-end gap-6">
      <div className={`${slot.aspect} ${slot.width} shrink-0 overflow-hidden rounded-md bg-cream shadow-[var(--shadow-book)]`}>
        {slot.kind === "front" ? (
          <CourseArt title={course.title} slug={course.slug} theme={course.theme} imageUrl={course.imageUrl} showTitle={!course.imageUrl} titleSize="sm" className="size-full" />
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element -- small admin preview
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-[0.8rem] text-muted">{slot.kind === "back" ? "None" : ""}</div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <p className="font-bold">{slot.label}</p>
        <p className="max-w-xs text-[0.95rem] text-muted">{slot.hint}</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id={id} aria-label={`${slot.label} image file`}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : url ? "Replace image" : "Upload image"}
            <span className="sr-only"> ({slot.label})</span>
          </Button>
          {url && (
            <Button type="button" variant="ghost" disabled={busy} onClick={async () => {
              const r = await setCover(course.id, null, slot.kind);
              setMsg(r.ok ? { ok: true, text: slot.kind === "front" ? "Using the generated cover." : "Removed." } : { ok: false, text: r.error });
              router.refresh();
            }}>
              {slot.kind === "front" ? "Use generated cover" : "Remove"}
            </Button>
          )}
        </div>
        {msg}
      </div>
    </div>
  );
}

export function StatusControls({ course, publishedLessons }: { course: EditorCourse; publishedLessons: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const go = (s: "draft" | "published" | "archived", confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      const r = await setCourseStatus(course.id, s);
      setMsg(r.ok ? { ok: true, text: "Updated." } : { ok: false, text: r.error });
      router.refresh();
    });
  };
  return (
    <Panel title="Visibility" id="status-h">
      <p className="mb-4">
        {course.status === "published" && "Published: listed in the catalog and on sale."}
        {course.status === "draft" && "Draft: only administrators can see it."}
        {course.status === "archived" && "Archived: hidden from the catalog and no longer sold. Students who have it keep access."}
      </p>
      <div className="flex flex-wrap gap-3">
        {course.status !== "published" && <Button disabled={pending || publishedLessons === 0} onClick={() => go("published")}>Publish</Button>}
        {course.status === "published" && <Button variant="secondary" disabled={pending} onClick={() => go("archived", "Archive this course? It leaves the catalog; students who have it keep access.")}>Archive</Button>}
        {course.status !== "draft" && course.students === 0 && <Button variant="ghost" disabled={pending} onClick={() => go("draft")}>Back to draft</Button>}
        {course.status === "draft" && course.students === 0 && (
          <Button variant="ghost" disabled={pending} onClick={() => {
            if (!window.confirm(`Delete “${course.title}” and all its lessons permanently? This can't be undone.`)) return;
            start(async () => { const r = await deleteCourse(course.id); if (r && !r.ok) setMsg({ ok: false, text: r.error }); });
          }}>Delete draft</Button>
        )}
        {course.status === "published" && <Link href={`/courses/${course.slug}`} className="inline-flex min-h-12 items-center px-2 font-bold underline">View course page</Link>}
      </div>
      {publishedLessons === 0 && course.status !== "published" && <p className="mt-3 text-[0.95rem] text-muted">Publish at least one lesson first.</p>}
      <div className="mt-3">{msg}</div>
    </Panel>
  );
}

export function LessonManager({ courseId, lessons }: { courseId: string; lessons: EditorLesson[] }) {
  const router = useRouter();
  const [order, setOrder] = useState(lessons);
  const [title, setTitle] = useState("");
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const sync = lessons.map((l) => l.id).join() !== order.map((l) => l.id).join() && order.length === lessons.length ? order : lessons;

  function move(i: number, d: -1 | 1) {
    const list = [...sync];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    setOrder(list);
    start(async () => {
      const r = await reorderLessons(courseId, list.map((l) => l.id));
      setMsg(r.ok ? { ok: true, text: "Order saved." } : { ok: false, text: r.error });
      router.refresh();
    });
  }

  return (
    <Panel title="Lessons" id="lessons-h">
      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {sync.map((l, i) => (
          <li key={l.id} className="flex items-center gap-3 bg-card px-3 py-3 sm:px-4">
            <div className="flex flex-col">
              <button type="button" aria-label={`Move ${l.title} up`} disabled={i === 0 || pending} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-lg hover:bg-black/5 disabled:opacity-25">▲</button>
              <button type="button" aria-label={`Move ${l.title} down`} disabled={i === sync.length - 1 || pending} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-lg hover:bg-black/5 disabled:opacity-25">▼</button>
            </div>
            <span className="font-display tabular w-7 text-center font-bold text-muted">{i + 1}</span>
            <Link href={`/admin/courses/${courseId}/lessons/${l.id}`} className="min-w-0 flex-1 rounded-xl px-2 py-1 hover:bg-cream/60">
              <span className="block font-bold">{l.title}</span>
              <span className="mt-1 flex flex-wrap gap-1.5">
                <StatusPill tone={l.published ? "ok" : "warn"}>{l.published ? "Published" : "Unpublished"}</StatusPill>
                <StatusPill tone={l.video === "ready" ? "ok" : l.video === "failed" ? "bad" : l.video === "none" ? "muted" : "gold"}>
                  {l.video === "ready" ? "Video ready" : l.video === "failed" ? "Video failed" : l.video === "none" ? "No video" : "Video processing"}
                </StatusPill>
                <StatusPill tone={l.hasAudio ? "ok" : "muted"}>{l.hasAudio ? "Audio" : "No audio"}</StatusPill>
                {l.preview && <StatusPill tone="gold">Free preview</StatusPill>}
                {l.duration ? <span className="text-[0.85rem] text-muted">{clock(l.duration)}</span> : null}
              </span>
            </Link>
          </li>
        ))}
        {!sync.length && <li className="bg-card p-5 text-muted">No lessons yet.</li>}
      </ol>
      <form
        className="mt-5 flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await createLesson(courseId, title);
            if (r.ok && r.data) router.push(`/admin/courses/${courseId}/lessons/${r.data}`);
            else if (!r.ok) setMsg({ ok: false, text: r.error });
          });
        }}
      >
        <label htmlFor="new-lesson" className="sr-only">New lesson title</label>
        <input id="new-lesson" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New lesson title" maxLength={200} required
          className="min-h-12 flex-1 rounded-full border border-line bg-paper px-5 focus:border-ink focus:outline-none" />
        <Button type="submit" disabled={pending || !title.trim()}>Add lesson</Button>
      </form>
      <div className="mt-3">{msg}</div>
    </Panel>
  );
}
