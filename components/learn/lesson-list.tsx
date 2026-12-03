import Link from "next/link";
import { CheckIcon, LockIcon, PlaySmallIcon } from "@/components/ui/icons";
import type { LessonRow } from "@/lib/data/learn";
import { clock } from "@/lib/format";

/** Numbered lesson list: completed (check), in progress (bar), locked (no access, not a preview). */
export function LessonList({ courseSlug, lessons, hasAccess, currentId, compact }: { courseSlug: string; lessons: LessonRow[]; hasAccess: boolean; currentId?: string; compact?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {lessons.map((l) => {
        const open = hasAccess || l.isFreePreview;
        const pct = l.durationSeconds ? Math.min(100, (100 * l.maxPositionSeconds) / l.durationSeconds) : 0;
        const current = l.id === currentId;
        const body = (
          <>
            <span className={`font-display tabular grid shrink-0 place-items-center rounded-full font-bold ${compact ? "size-9 text-[0.95rem]" : "size-11 text-[1.05rem]"} ${l.completed ? "bg-ink text-paper" : current ? "bg-gold text-ink" : "bg-cream text-ink"}`}>
              {l.completed ? <CheckIcon className="size-4" /> : l.number}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block font-bold ${compact ? "text-[1rem]" : "text-[1.15rem]"} ${current ? "text-ink" : ""}`}>{l.title}</span>
              <span className="mt-0.5 flex items-center gap-2 text-[0.95rem] text-muted">
                {l.durationSeconds ? clock(l.durationSeconds) : null}
                {l.isFreePreview && !hasAccess && <span className="rounded-full bg-gold/20 px-2 text-[0.8rem] font-bold text-gold-deep">Free preview</span>}
                {l.completed ? <span className="sr-only">Completed</span> : pct > 0 ? <span className="sr-only">{Math.round(pct)}% watched</span> : null}
              </span>
              {!l.completed && pct > 0 && (
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line" aria-hidden="true"><span className="block h-full rounded-full bg-gold-deep" style={{ width: `${pct}%` }} /></span>
              )}
            </span>
            <span className="shrink-0 text-muted" aria-hidden="true">{open ? <PlaySmallIcon className="size-4" /> : <LockIcon className="size-4" />}</span>
          </>
        );
        const cls = `flex items-center gap-4 ${compact ? "px-4 py-3" : "px-5 py-4 sm:px-6"} ${current ? "bg-cream/70" : ""}`;
        return (
          <li key={l.id}>
            {open ? (
              <Link href={`/learn/${courseSlug}/${l.id}`} aria-current={current ? "page" : undefined} className={`${cls} transition-colors hover:bg-cream/60`}>{body}</Link>
            ) : (
              <div className={`${cls} opacity-70`}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
