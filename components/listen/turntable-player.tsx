"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadListenLesson } from "@/app/(student)/listen/actions";
import type { CoverTheme } from "@/components/course/course-art";
import { Back15Icon, Fwd15Icon, NextIcon, PauseIcon, PlaySmallIcon, PrevIcon } from "@/components/ui/icons";
import type { ListenLesson } from "@/lib/data/learn";
import { clock } from "@/lib/format";
import { postProgress } from "@/lib/progress-client";
import { Record } from "./record";

type Outline = { id: string; number: number; title: string; open: boolean };

const SAVE_EVERY_S = 10;
const RATES = [1, 1.25, 1.5, 0.75] as const;

function spoken(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m} minute${m === 1 ? "" : "s"} ${s} second${s === 1 ? "" : "s"}`;
}

/**
 * Audio mode. One persistent <audio> element for the whole session: previous
 * and next swap its source in place, so playback keeps going (and the lock
 * screen / car controls keep working) instead of starting a new page.
 * Media Session: metadata, play/pause, ±15 s, seek, previous/next lesson.
 * Progress: same record as video (one per lesson), saved every ~10 s, on
 * pause, on end and when the page is hidden.
 */
export function TurntablePlayer({
  course,
  outline,
  initial,
}: {
  course: { slug: string; title: string; theme: CoverTheme; imageUrl: string | null };
  outline: Outline[];
  initial: ListenLesson;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [lesson, setLesson] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(initial.positionSeconds);
  const [duration, setDuration] = useState(initial.durationSeconds ?? 0);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [status, setStatus] = useState<string | null>(null);
  const saved = useRef({ at: initial.positionSeconds, lessonId: initial.lessonId });
  const resumeAt = useRef(initial.positionSeconds);
  const autoplay = useRef(false);
  const lastError = useRef(0);

  const idx = outline.findIndex((o) => o.id === lesson.lessonId);
  const prev = outline.slice(0, Math.max(0, idx)).reverse().find((o) => o.open);
  const next = outline.slice(idx + 1).find((o) => o.open);

  const save = useCallback((seconds: number) => {
    const id = saved.current.lessonId;
    saved.current.at = seconds;
    void postProgress({ lessonId: id, seconds: Math.floor(seconds) });
  }, []);

  const load = useCallback(
    async (lessonId: string, play: boolean, resumeFrom?: number) => {
      const el = audio.current;
      if (el && !el.paused) el.pause();
      if (el && el.currentTime > 0) save(el.currentTime);
      setStatus("Loading…");
      const data = await loadListenLesson({ course: course.slug, lessonId });
      if (!data) {
        setStatus("That lesson isn't available.");
        return;
      }
      saved.current = { at: resumeFrom ?? data.positionSeconds, lessonId: data.lessonId };
      resumeAt.current = resumeFrom ?? data.positionSeconds;
      autoplay.current = play && !!data.audioUrl;
      setLesson(data);
      setTime(data.positionSeconds);
      setDuration(data.durationSeconds ?? 0);
      setStatus(null);
      const url = new URL(window.location.href);
      url.searchParams.set("lesson", data.lessonId);
      window.history.replaceState(null, "", url.pathname + url.search);
    },
    [course.slug, save],
  );

  // New source: restore position, keep rate, optionally continue playing.
  useEffect(() => {
    const el = audio.current;
    if (!el || !lesson.audioUrl) return;
    el.src = lesson.audioUrl;
    el.load();
    el.playbackRate = rate;
    const onMeta = () => {
      if (resumeAt.current > 0 && resumeAt.current < el.duration - 5) el.currentTime = resumeAt.current;
      if (autoplay.current) void el.play().catch(() => setPlaying(false));
      autoplay.current = false;
    };
    el.addEventListener("loadedmetadata", onMeta, { once: true });
    return () => el.removeEventListener("loadedmetadata", onMeta);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the lesson's source changes
  }, [lesson.lessonId, lesson.audioUrl]);

  // Media Session (lock screen, headphones, car).
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: lesson.title,
      artist: "Joshua David Academy",
      album: `${course.title} · Lesson ${lesson.number}`,
      artwork: course.imageUrl
        ? [{ src: course.imageUrl, sizes: "512x512", type: "image/jpeg" }]
        : [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
    });
    const el = () => audio.current;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        /* unsupported action */
      }
    };
    set("play", () => void el()?.play());
    set("pause", () => el()?.pause());
    set("seekbackward", (d) => { const a = el(); if (a) a.currentTime = Math.max(0, a.currentTime - (d.seekOffset ?? 15)); });
    set("seekforward", (d) => { const a = el(); if (a) a.currentTime = Math.min(a.duration || Infinity, a.currentTime + (d.seekOffset ?? 15)); });
    set("seekto", (d) => { const a = el(); if (a && typeof d.seekTime === "number") a.currentTime = d.seekTime; });
    set("previoustrack", prev ? () => void load(prev.id, true) : null);
    set("nexttrack", next ? () => void load(next.id, true) : null);
    return () => {
      for (const a of ["play", "pause", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"] as MediaSessionAction[]) set(a, null);
    };
  }, [lesson, course, prev, next, load]);

  // Save when the page is hidden (app switch, lock).
  useEffect(() => {
    const onHide = () => {
      const a = audio.current;
      if (document.visibilityState === "hidden" && a && Math.abs(a.currentTime - saved.current.at) >= 1) save(a.currentTime);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [save]);

  function toggle() {
    const a = audio.current;
    if (!a || !lesson.audioUrl) return;
    if (a.paused) void a.play().catch(() => setStatus("Tap play again to start."));
    else a.pause();
  }
  function skip(delta: number) {
    const a = audio.current;
    if (a) a.currentTime = Math.min(Math.max(0, a.currentTime + delta), a.duration || a.currentTime + delta);
  }
  function cycleRate() {
    const nextRate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    setRate(nextRate);
    if (audio.current) audio.current.playbackRate = nextRate;
  }

  const hasAudio = !!lesson.audioUrl;
  const pct = duration ? Math.min(100, (100 * time) / duration) : 0;

  return (
    <section
      aria-label="Audio player"
      className={`cover-${course.theme} relative isolate min-h-[calc(100dvh-5.5rem)] overflow-hidden text-[var(--ink-on)]`}
      onKeyDown={(e) => {
        const tag = (e.target as HTMLElement).tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "A") return;
        if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
        if (e.key === "j") skip(-15);
        if (e.key === "l") skip(15);
      }}
    >
      {/* Full-bleed gradient from the course palette */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_20%_15%,var(--sky-a)_0%,var(--sky-b)_38%,var(--hill-a)_70%,var(--hill-b)_100%)]" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_80%_90%,rgb(0_0_0/0.25),transparent)]" />

      <audio
        ref={audio}
        preload="metadata"
        onPlay={() => { setPlaying(true); setStatus(null); }}
        onPause={() => { setPlaying(false); const a = audio.current; if (a) save(a.currentTime); }}
        onEnded={() => { setPlaying(false); const a = audio.current; if (a) save(a.duration || a.currentTime); if (next) void load(next.id, true); }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setTime(t);
          if (Math.abs(t - saved.current.at) >= SAVE_EVERY_S) save(t);
          if ("mediaSession" in navigator && e.currentTarget.duration) {
            try { navigator.mediaSession.setPositionState({ duration: e.currentTarget.duration, position: t, playbackRate: e.currentTarget.playbackRate }); } catch { /* ignore */ }
          }
        }}
        onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration); }}
        onWaiting={() => setStatus("Buffering…")}
        onPlaying={() => setStatus(null)}
        onError={() => {
          // Most likely an expired signed URL after a long pause: fetch a fresh one and resume
          // here. A second failure within a minute means the file itself is the problem.
          const now = Date.now();
          if (now - lastError.current < 60_000) {
            setStatus("This audio couldn't be played. Please try again later or watch the video.");
            return;
          }
          lastError.current = now;
          const at = audio.current?.currentTime || time;
          setStatus("Reconnecting…");
          void load(lesson.lessonId, false, at).then(() => setStatus("Ready. Press play to continue."));
        }}
      />

      <div className="mx-auto grid max-w-7xl items-center gap-8 px-6 pt-6 pb-28 sm:px-10 md:pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 lg:pt-12">
        <div className="mx-auto w-[min(82vw,34rem)] lg:w-full">
          <Record slug={course.slug} title={course.title} theme={course.theme} imageUrl={course.imageUrl} playing={playing} />
        </div>

        <div className="w-full max-w-xl justify-self-center lg:justify-self-start">
          <p className="eyebrow opacity-80">{course.title}</p>
          <p className="mt-3 text-[1.1rem] font-bold opacity-80">Lesson {lesson.number}</p>
          <h1 className="mt-1 text-[clamp(2.4rem,6vw,4.4rem)] font-extrabold tracking-[-0.045em]" aria-live="polite">{lesson.title}</h1>

          {hasAudio ? (
            <>
              <div className="mt-8">
                <label htmlFor="seek" className="sr-only">Position</label>
                <input
                  id="seek" type="range" min={0} max={Math.max(1, Math.floor(duration))} step={1} value={Math.floor(time)}
                  onChange={(e) => { const a = audio.current; const v = Number(e.target.value); setTime(v); if (a) a.currentTime = v; }}
                  aria-valuetext={`${spoken(time)} of ${spoken(duration)}`}
                  className="turntable-range block w-full"
                  style={{ ["--pct" as string]: `${pct}%` }}
                />
                <div className="tabular mt-2 flex justify-between text-[0.95rem] font-bold opacity-80">
                  <span>{clock(time)}</span>
                  <span>-{clock(Math.max(0, duration - time))}</span>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2 sm:justify-start sm:gap-5">
                <button type="button" onClick={() => skip(-15)} aria-label="Back 15 seconds" className="grid size-12 place-items-center rounded-full hover:bg-black/10"><Back15Icon /></button>
                <button type="button" onClick={() => prev && void load(prev.id, playing)} disabled={!prev} aria-label="Previous lesson" className="grid size-12 place-items-center rounded-full hover:bg-black/10 disabled:opacity-30"><PrevIcon /></button>
                <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"}
                  className="grid size-[5.5rem] place-items-center rounded-full bg-paper text-ink shadow-[0_18px_40px_-12px_rgb(0_0_0/0.45)] transition-transform active:scale-95">
                  {playing ? <PauseIcon className="size-9" /> : <PlaySmallIcon className="ml-1 size-9" />}
                </button>
                <button type="button" onClick={() => next && void load(next.id, playing)} disabled={!next} aria-label="Next lesson" className="grid size-12 place-items-center rounded-full hover:bg-black/10 disabled:opacity-30"><NextIcon /></button>
                <button type="button" onClick={() => skip(15)} aria-label="Forward 15 seconds" className="grid size-12 place-items-center rounded-full hover:bg-black/10"><Fwd15Icon /></button>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" onClick={cycleRate} aria-label={`Playback speed ${rate} times`} className="tabular min-h-11 rounded-full bg-black/10 px-4 font-bold hover:bg-black/15">{rate}×</button>
                <Link href={`/learn/${course.slug}/${lesson.lessonId}`} className="min-h-11 content-center rounded-full bg-black/10 px-4 font-bold hover:bg-black/15">Watch the video</Link>
                {lesson.completed && <span className="rounded-full bg-black/10 px-4 py-2 font-bold">Completed</span>}
              </div>
            </>
          ) : (
            <div className="mt-8 rounded-[1.5rem] bg-black/10 p-6">
              <p className="text-[1.2rem] font-bold">Audio-only version not available.</p>
              <p className="mt-2 opacity-80">You can still watch this lesson, and your progress is shared between watching and listening.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href={`/learn/${course.slug}/${lesson.lessonId}`} className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-display font-semibold text-paper">Watch the video</Link>
                {next && <button type="button" onClick={() => void load(next.id, false)} className="min-h-12 rounded-full bg-black/10 px-6 font-bold">Next lesson</button>}
              </div>
            </div>
          )}
          <p role="status" className="mt-4 min-h-6 text-[1rem] font-bold opacity-80">{status}</p>
        </div>
      </div>
    </section>
  );
}
