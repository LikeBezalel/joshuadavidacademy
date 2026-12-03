"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  addPrompt, addResource, audioUploadUrl, deleteLesson, deletePrompt, finishVideoUpload, refreshVideoStatus, removeResource, removeVideo,
  resourceUploadUrl, saveTranscript, setAudio, startVideoUpload, updateLesson, updatePrompt, updateResource,
} from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/format";
import { audioDuration, prettyBytes, uploadToBunny, uploadToStorage, type RunningUpload } from "@/lib/upload-client";
import { Field, field, Panel, StatusPill } from "./ui";
import { ProgressBar, useResult } from "./use-result";

export type EditorLessonFull = {
  id: string; courseId: string; title: string; description: string; published: boolean; preview: boolean; duration: number | null;
  video: { status: "none" | "uploading" | "processing" | "ready" | "failed"; filename: string | null; error: string | null; configured: boolean };
  audio: { duration: number | null; url: string | null } | null;
  resources: { id: string; title: string; kind: "study_guide" | "notes" | "other"; size: number | null }[];
  prompts: { id: string; prompt: string }[];
  transcript: { text: string; source: string | null; editedAt: string | null };
  hasHistory: boolean;
};

/** Warn before leaving the page while an upload is running. */
function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [active]);
}

export function LessonDetails({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const [v, setV] = useState({ title: lesson.title, description: lesson.description, published: lesson.published, preview: lesson.preview });
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <Panel title="Details" id="ld-h">
      <form className="grid gap-5" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateLesson({ id: lesson.id, title: v.title, description: v.description, published: v.published, is_free_preview: v.preview });
          setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
          if (r.ok) router.refresh();
        });
      }}>
        <Field label="Title" htmlFor="l-title"><input id="l-title" className={field} value={v.title} maxLength={200} required onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="Summary" htmlFor="l-desc" hint="A sentence or two under the lesson title.">
          <textarea id="l-desc" className={`${field} min-h-28 py-3`} value={v.description} maxLength={5000} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </Field>
        <div className="grid gap-3">
          <label className="flex min-h-12 items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 accent-[var(--color-ink)]" checked={v.published} onChange={(e) => setV({ ...v, published: e.target.checked })} />
            <span><strong>Published</strong><span className="block text-[0.95rem] text-muted">Students with access can see it. Unpublished lessons are visible only to administrators.</span></span>
          </label>
          <label className="flex min-h-12 items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 accent-[var(--color-ink)]" checked={v.preview} onChange={(e) => setV({ ...v, preview: e.target.checked })} />
            <span><strong>Free preview</strong><span className="block text-[0.95rem] text-muted">Any signed-in visitor can watch it before buying.</span></span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button>
          {msg}
        </div>
      </form>
    </Panel>
  );
}

export function VideoPanel({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<RunningUpload | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();
  const status = progress !== null ? "uploading" : lesson.video.status;
  useLeaveGuard(progress !== null);

  // While Bunny processes, check every 15 s (the webhook normally gets there first).
  useEffect(() => {
    if (progress !== null || (status !== "processing" && status !== "uploading") || !lesson.video.configured) return;
    const t = setInterval(async () => {
      const r = await refreshVideoStatus(lesson.id);
      if (r.ok && r.data !== status) router.refresh();
    }, 15000);
    return () => clearInterval(t);
  }, [status, progress, lesson.id, lesson.video.configured, router]);

  useEffect(() => () => running.current?.abort(), []);

  async function upload(file: File) {
    if (!file.type.startsWith("video/")) return setMsg({ ok: false, text: "Choose a video file (MP4 or MOV)." });
    if (lesson.video.status !== "none" && !window.confirm("Replace the current video? Students will see “processing” until the new one is ready.")) return;
    setMsg(null);
    const s = await startVideoUpload(lesson.id, file.name);
    if (!s.ok || !s.data) return setMsg({ ok: false, text: s.ok ? "Couldn't start the upload." : s.error });
    setProgress(0);
    const up = uploadToBunny(s.data, file, lesson.title, setProgress);
    running.current = up;
    try {
      await up.promise;
      await finishVideoUpload(lesson.id, s.data.videoId);
      setMsg({ ok: true, text: "Uploaded. Bunny is processing the video — this usually takes a few minutes." });
    } catch {
      setMsg({ ok: false, text: "The upload stopped. Choose the same file again to resume." });
    } finally {
      running.current = null;
      setProgress(null);
      router.refresh();
    }
  }

  const pill = {
    none: <StatusPill tone="muted">No video</StatusPill>,
    uploading: <StatusPill tone="gold">Uploading</StatusPill>,
    processing: <StatusPill tone="gold">Processing</StatusPill>,
    ready: <StatusPill tone="ok">Ready</StatusPill>,
    failed: <StatusPill tone="bad">Failed</StatusPill>,
  }[status];

  return (
    <Panel title="Video" id="lv-h" actions={pill}>
      {!lesson.video.configured && (
        <p className="mb-4 rounded-2xl bg-amber/15 p-4 text-[0.95rem]">Video hosting isn&rsquo;t connected yet. Once the Bunny Stream keys are added, uploads go straight from this page to Bunny.</p>
      )}
      <div className="grid gap-4">
        {lesson.video.filename && <p className="text-[0.95rem] text-muted">File: {lesson.video.filename}{lesson.duration ? ` · ${clock(lesson.duration)}` : ""}</p>}
        {status === "failed" && <p className="text-danger">{lesson.video.error ?? "Bunny could not process this video."} Try uploading it again.</p>}
        {status === "uploading" && progress === null && <p className="text-[0.95rem] text-muted">An upload was started but didn&rsquo;t finish. Choose the file again to start over.</p>}
        {progress !== null && <ProgressBar value={progress} label="Uploading to Bunny Stream" />}
        <input ref={input} id="video-file" type="file" accept="video/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="secondary" disabled={!lesson.video.configured || progress !== null || busy} onClick={() => input.current?.click()}>
            {lesson.video.status === "none" ? "Upload video" : "Replace video"}
          </Button>
          {progress !== null && <Button type="button" variant="ghost" onClick={() => running.current?.abort()}>Pause upload</Button>}
          {(status === "processing" || status === "failed") && lesson.video.configured && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => start(async () => { const r = await refreshVideoStatus(lesson.id); if (!r.ok) setMsg({ ok: false, text: r.error }); router.refresh(); })}>Check status</Button>
          )}
          {lesson.video.status !== "none" && progress === null && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => {
              if (!window.confirm("Remove this video? Students won't be able to watch it.")) return;
              start(async () => { const r = await removeVideo(lesson.id); setMsg(r.ok ? { ok: true, text: "Video removed." } : { ok: false, text: r.error }); router.refresh(); });
            }}>Remove</Button>
          )}
        </div>
        {msg}
      </div>
    </Panel>
  );
}

export function AudioPanel({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<RunningUpload | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();
  useLeaveGuard(progress !== null);
  useEffect(() => () => running.current?.abort(), []);

  async function upload(file: File) {
    if (file.size > 500 * 1024 * 1024) return setMsg({ ok: false, text: "Audio files must be under 500 MB." });
    setMsg(null);
    const type = file.type || (file.name.toLowerCase().endsWith(".m4a") ? "audio/mp4" : file.name.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : "");
    const s = await audioUploadUrl(lesson.id, type);
    if (!s.ok || !s.data) return setMsg({ ok: false, text: s.ok ? "Couldn't start the upload." : s.error });
    setProgress(0);
    const [dur] = await Promise.all([audioDuration(file)]);
    const up = uploadToStorage(s.data, new File([file], file.name, { type }), setProgress);
    running.current = up;
    try {
      await up.promise;
      const r = await setAudio(lesson.id, s.data.path, dur);
      setMsg(r.ok ? { ok: true, text: "Audio added. Students can now listen on the turntable." } : { ok: false, text: r.error });
    } catch {
      setMsg({ ok: false, text: "The upload stopped. Choose the same file again to resume." });
    } finally {
      running.current = null;
      setProgress(null);
      router.refresh();
    }
  }

  return (
    <Panel title="Audio" id="la-h" actions={lesson.audio ? <StatusPill tone="ok">Audio ready</StatusPill> : <StatusPill tone="muted">No audio</StatusPill>}>
      <p className="mb-4 text-[0.95rem] text-muted">
        Optional. Upload an audio-only version (M4A, AAC or MP3) for listening with the screen off. Without it, students see &ldquo;Audio-only version not available.&rdquo;
      </p>
      <div className="grid gap-4">
        {lesson.audio?.url && (
          <div>
            <audio controls preload="none" src={lesson.audio.url} className="w-full" />
            {lesson.audio.duration ? <p className="mt-1 text-[0.95rem] text-muted">Length {clock(lesson.audio.duration)}</p> : null}
          </div>
        )}
        {progress !== null && <ProgressBar value={progress} label="Uploading audio" />}
        <input ref={input} id="audio-file" type="file" accept="audio/mp4,audio/x-m4a,audio/aac,audio/mpeg,.m4a,.mp3,.aac" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="secondary" disabled={progress !== null || busy} onClick={() => input.current?.click()}>{lesson.audio ? "Replace audio" : "Upload audio"}</Button>
          {progress !== null && <Button type="button" variant="ghost" onClick={() => running.current?.abort()}>Pause upload</Button>}
          {lesson.audio && progress === null && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => {
              if (!window.confirm("Remove the audio version?")) return;
              start(async () => { const r = await setAudio(lesson.id, null, null); setMsg(r.ok ? { ok: true, text: "Audio removed." } : { ok: false, text: r.error }); router.refresh(); });
            }}>Remove</Button>
          )}
        </div>
        {msg}
      </div>
    </Panel>
  );
}

const KINDS = { study_guide: "Study guide", notes: "Notes", other: "Other" } as const;

export function ResourcesPanel({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<keyof typeof KINDS>("study_guide");
  const [progress, setProgress] = useState<number | null>(null);
  const [setMsg, msg] = useResult();
  
  useLeaveGuard(progress !== null);

  async function upload(file: File) {
    if (file.type !== "application/pdf") return setMsg({ ok: false, text: "Choose a PDF file." });
    if (file.size > 50 * 1024 * 1024) return setMsg({ ok: false, text: "PDFs must be under 50 MB." });
    const t = title.trim() || file.name.replace(/\.pdf$/i, "");
    setMsg(null);
    const s = await resourceUploadUrl(lesson.id);
    if (!s.ok || !s.data) return setMsg({ ok: false, text: s.ok ? "Couldn't start the upload." : s.error });
    setProgress(0);
    try {
      await uploadToStorage(s.data, file, setProgress).promise;
      const r = await addResource(lesson.id, s.data.path, file.size, { title: t, kind });
      setMsg(r.ok ? { ok: true, text: "File added." } : { ok: false, text: r.error });
      if (r.ok) setTitle("");
    } catch {
      setMsg({ ok: false, text: "The upload failed. Please try again." });
    } finally {
      setProgress(null);
      router.refresh();
    }
  }

  return (
    <Panel title="Notes & downloads" id="lr-h">
      <ul className="mb-5 grid gap-3">
        {lesson.resources.map((r) => <ResourceRow key={r.id} r={r} onError={(text) => setMsg({ ok: false, text })} />)}
        {!lesson.resources.length && <li className="text-muted">No files yet.</li>}
      </ul>
      <div className="grid gap-4 rounded-2xl border border-dashed border-line p-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label="Title" htmlFor="r-title" hint="Leave blank to use the file name.">
            <input id="r-title" className={field} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Study guide" />
          </Field>
          <Field label="Kind" htmlFor="r-kind">
            <select id="r-kind" className={field} value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        {progress !== null && <ProgressBar value={progress} label="Uploading PDF" />}
        <input ref={input} id="pdf-file" type="file" accept="application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div><Button type="button" variant="secondary" disabled={progress !== null} onClick={() => input.current?.click()}>Add PDF</Button></div>
        {msg}
      </div>
    </Panel>
  );}

function ResourceRow({ r, onError }: { r: EditorLessonFull["resources"][number]; onError: (text: string) => void }) {
const router = useRouter();
const [busy, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [t, setT] = useState(r.title);
  const [k, setK] = useState(r.kind);
  return (
    <li className="rounded-2xl border border-line bg-paper p-3">
      {editing ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const x = await updateResource(r.id, { title: t, kind: k }); if (!x.ok) onError(x.error); setEditing(false); router.refresh(); }); }}>
          <label className="min-w-0 flex-1"><span className="sr-only">Title</span><input className={field} value={t} onChange={(e) => setT(e.target.value)} maxLength={200} required /></label>
          <label><span className="sr-only">Kind</span><select className={field} value={k} onChange={(e) => setK(e.target.value as typeof k)}>{Object.entries(KINDS).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
          <Button type="submit" size="sm" disabled={busy}>Save</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <a href={`/api/resources/${r.id}`} className="font-bold underline-offset-4 hover:underline">{r.title}</a>
            <p className="text-[0.9rem] text-muted">{KINDS[r.kind]}{r.size ? ` · ${prettyBytes(r.size)}` : ""}</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => {
            if (!window.confirm(`Remove “${r.title}”?`)) return;
            start(async () => { const x = await removeResource(r.id); if (!x.ok) onError(x.error); router.refresh(); });
          }}>Remove</Button>
        </div>
      )}
    </li>
  );
}

export function PromptsPanel({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();
  return (
    <Panel title="Reflection prompts" id="lp-h">
      <p className="mb-4 text-[0.95rem] text-muted">Questions for personal reflection. Answers are private to each student &mdash; administrators never see them.</p>
      <ol className="mb-5 grid gap-3">
        {lesson.prompts.map((p, i) => <PromptRow key={p.id} p={p} n={i + 1} onError={(text) => setMsg({ ok: false, text })} />)}
        {!lesson.prompts.length && <li className="text-muted">No prompts yet.</li>}
      </ol>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await addPrompt(lesson.id, text); if (r.ok) setText(""); setMsg(r.ok ? { ok: true, text: "Prompt added." } : { ok: false, text: r.error }); router.refresh(); }); }}>
        <label htmlFor="new-prompt" className="font-bold">New prompt</label>
        <textarea id="new-prompt" className={`${field} min-h-24 py-3`} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Where do you see God's faithfulness in your own story?" />
        <div className="flex flex-wrap items-center gap-4"><Button type="submit" disabled={busy || !text.trim()}>Add prompt</Button>{msg}</div>
      </form>
    </Panel>
  );}

function PromptRow({ p, n, onError }: { p: EditorLessonFull["prompts"][number]; n: number; onError: (text: string) => void }) {
const router = useRouter();
const [busy, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [t, setT] = useState(p.prompt);
  return (
    <li className="rounded-2xl border border-line bg-paper p-4">
      {editing ? (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await updatePrompt(p.id, t); if (!r.ok) onError(r.error); setEditing(false); router.refresh(); }); }}>
          <label className="sr-only" htmlFor={`p-${p.id}`}>Prompt {n}</label>
          <textarea id={`p-${p.id}`} className={`${field} min-h-24 py-3`} value={t} maxLength={1000} onChange={(e) => setT(e.target.value)} required />
          <p className="text-[0.9rem] text-muted">If students have already answered, keep the meaning the same so their answers still fit.</p>
          <div className="flex gap-3"><Button type="submit" size="sm" disabled={busy}>Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div>
        </form>
      ) : (
        <div className="flex flex-wrap items-start gap-3">
          <span className="font-display tabular font-bold text-muted">{n}</span>
          <p className="min-w-0 flex-1">{p.prompt}</p>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => {
            if (!window.confirm("Delete this prompt?")) return;
            start(async () => { const r = await deletePrompt(p.id); if (!r.ok) onError(r.error); router.refresh(); });
          }}>Delete</Button>
        </div>
      )}
    </li>
  );
}

export function TranscriptPanel({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const [text, setText] = useState(lesson.transcript.text);
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();
  return (
    <Panel title="Transcript" id="lt-h">
      <p className="mb-4 text-[0.95rem] text-muted">
        Shown under the video and included in search. Fix names and Scripture references here; edited transcripts are never overwritten by automatic captions.
      </p>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveTranscript(lesson.id, text); setMsg(r.ok ? { ok: true, text: "Transcript saved." } : { ok: false, text: r.error }); router.refresh(); }); }}>
        <label htmlFor="transcript" className="sr-only">Transcript</label>
        <textarea id="transcript" className={`${field} min-h-72 py-3 font-[inherit] leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy || text === lesson.transcript.text}>{busy ? "Saving…" : "Save transcript"}</Button>
          {lesson.transcript.editedAt && <span className="text-[0.9rem] text-muted">Last edited {new Date(lesson.transcript.editedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</span>}
          {msg}
        </div>
      </form>
    </Panel>
  );
}

export function DangerZone({ lesson }: { lesson: EditorLessonFull }) {
  const router = useRouter();
  const [setMsg, msg] = useResult();
  const [busy, start] = useTransition();
  return (
    <Panel title="Delete lesson" id="ldel-h">
      <p className="mb-4 text-[0.95rem] text-muted">
        {lesson.hasHistory
          ? "Students have progress or questions on this lesson, so it can't be deleted. Unpublish it to hide it."
          : lesson.published ? "Unpublish the lesson before deleting it." : "Deletes the lesson with its video, audio and files. This can't be undone."}
      </p>
      <Button type="button" variant="secondary" disabled={busy || lesson.hasHistory || lesson.published} onClick={() => {
        if (!window.confirm(`Delete “${lesson.title}” permanently?`)) return;
        start(async () => { const r = await deleteLesson(lesson.id); if (r.ok) router.push(`/admin/courses/${lesson.courseId}`); else setMsg({ ok: false, text: r.error }); });
      }}>Delete lesson</Button>
      <div className="mt-3">{msg}</div>
    </Panel>
  );
}
