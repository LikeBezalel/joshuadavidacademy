"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { postProgress } from "@/lib/progress-client";
import { BunnyPlayer } from "./bunny-player";

const SAVE_EVERY_S = 10;

/**
 * Lesson video with progress tracking: saves the position every ~10 s of
 * playback, on pause, on end and when the page is hidden. The server clamps
 * positions and marks the lesson complete at 90%.
 */
export function LessonVideo({ lessonId, src, title, completed }: { lessonId: string; src: string; title: string; completed: boolean }) {
  const router = useRouter();
  const last = useRef({ saved: -SAVE_EVERY_S, current: 0 });
  const done = useRef(completed);

  async function save(seconds: number) {
    last.current.saved = seconds;
    const res = await postProgress({ lessonId, seconds: Math.floor(seconds) });
    if (res.completed && !done.current) {
      done.current = true;
      router.refresh(); // show the completed state and unlock the certificate check
    }
  }

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden" && Math.abs(last.current.current - last.current.saved) >= 1) void save(last.current.current);
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save reads refs only
  }, [lessonId]);

  return (
    <BunnyPlayer
      src={src}
      title={title}
      onTimeUpdate={({ seconds }) => {
        last.current.current = seconds;
        if (Math.abs(seconds - last.current.saved) >= SAVE_EVERY_S) void save(seconds);
      }}
      onPause={() => void save(last.current.current)}
      onEnded={() => void save(last.current.current)}
    />
  );
}
