/** Stat tile (dataviz: label · value · delta vs a named period). Up is good for every stat here. */
export function StatTile({ label, value, previous, display }: { label: string; value: number; previous: number; display: (v: number) => string }) {
  const diff = value - previous;
  const pct = previous > 0 ? Math.round((diff / previous) * 100) : null;
  const dir = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  return (
    <div className="card p-5">
      <p className="text-[0.95rem] font-bold text-muted">{label}</p>
      <p className="mt-1 font-display text-[2rem] leading-tight font-semibold tabular-nums">{display(value)}</p>
      <p className={`mt-1 text-[0.9rem] ${dir === "up" ? "text-success" : dir === "down" ? "text-danger" : "text-muted"}`}>
        <span aria-hidden="true">{dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}</span>
        {dir === "flat" ? "Same as" : `${dir === "up" ? "Up" : "Down"} ${pct !== null ? `${Math.abs(pct)}%` : display(Math.abs(diff))} vs`} the 30 days before
      </p>
    </div>
  );
}
