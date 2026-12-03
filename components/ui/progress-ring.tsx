/** Circular progress (the "33%" ring on the Continue card). */
export function ProgressRing({ value, size = 160, stroke = 10, label, tone = "light" }: { value: number; size?: number; stroke?: number; label?: string; tone?: "light" | "dark" }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${pct}% complete`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill={tone === "light" ? "rgb(255 255 255 / 0.28)" : "rgb(255 255 255 / 0.06)"} stroke={tone === "light" ? "rgb(255 255 255 / 0.45)" : "rgb(255 255 255 / 0.15)"} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone === "light" ? "#fbfaf6" : "#c9a35b"} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: "stroke-dashoffset 900ms var(--ease-out-soft)" }} />
      </svg>
      <span className={`font-display tabular absolute ${size < 120 ? "text-[1.3rem]" : "text-[clamp(1.6rem,4vw,2.6rem)]"} font-bold tracking-[-0.04em] ${tone === "light" ? "text-ink" : "text-paper"}`}>{pct}%</span>
    </div>
  );
}
