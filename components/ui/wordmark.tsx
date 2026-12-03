import Link from "next/link";

/** Two-line uppercase wordmark. href={null} renders plain text (e.g. the gate page). */
export function Wordmark({ href = "/", tone = "ink" }: { href?: string | null; tone?: "ink" | "paper" }) {
  const cls = `font-display block text-[0.95rem] leading-[1.02] font-extrabold uppercase tracking-[-0.01em] ${tone === "paper" ? "text-paper" : "text-ink"}`;
  const text = <>Joshua David<br />Academy</>;
  if (href === null) return <span className={cls}>{text}</span>;
  return <Link href={href} aria-label="Joshua David Academy, home" className={cls}>{text}</Link>;
}
