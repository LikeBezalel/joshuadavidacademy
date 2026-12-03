"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { postProgress } from "@/lib/progress-client";

export function CompleteToggle({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-pressed={completed} disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await postProgress({ lessonId, complete: !completed });
          setFailed(!res.ok);
          setBusy(false);
          router.refresh();
        }}
        className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-display text-[1.05rem] font-semibold transition-colors ${completed ? "bg-success text-paper" : "bg-card text-ink ring-1 ring-line hover:bg-paper"}`}>
        <CheckIcon className="size-5" />{completed ? "Completed" : busy ? "Saving…" : "Mark complete"}
      </button>
      {failed && <span role="alert" className="text-[0.95rem] text-danger">Couldn&apos;t save. Try again.</span>}
    </div>
  );
}
