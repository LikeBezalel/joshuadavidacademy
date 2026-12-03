"use client";

import { useEffect, useRef, useState } from "react";

export type Column = { key: string; label: string; value: number; detail?: string };

const H = 260;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/**
 * Single-series money column chart (values in cents) (dataviz skill: one colour, no legend — the
 * title names it; bars ≤24px with a 4px rounded data end; hairline grid;
 * direct labels only on the peak and the latest value; per-bar tooltip on
 * hover AND keyboard focus; the same numbers in a table view below).
 */
export function ColumnChart({ data, currency, title }: { data: Column[]; currency: string; title: string }) {
  const [active, setActive] = useState<number | null>(null);
  // Draw at the real pixel width so 12px text stays 12px on a phone (720 until measured).
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = W < 560;
  const PAD = { top: 28, right: 8, bottom: 30, left: narrow ? 44 : 56 };
  const cur = currency.toUpperCase();
  const format = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
  // Compact labels built by hand: Intl's compact notation differs between Node's and the
  // browser's ICU data ("$0" vs "$0.0"), which breaks hydration.
  const compact = (cents: number) => {
    const v = cents / 100;
    const [n, unit] = Math.abs(v) >= 1e6 ? [v / 1e6, "M"] : Math.abs(v) >= 1e3 ? [v / 1e3, "K"] : [v, ""];
    return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, minimumFractionDigits: 0, maximumFractionDigits: unit ? 1 : 0 }).format(n) + unit;
  };
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const band = iw / Math.max(data.length, 1);
  const bw = Math.min(24, band * 0.6);
  const y = (v: number) => PAD.top + ih - (Math.max(v, 0) / max) * ih;
  const peak = data.reduce((b, d, i) => (d.value > (data[b]?.value ?? -Infinity) ? i : b), 0);
  const labelled = new Set([peak, data.length - 1].filter((i) => (data[i]?.value ?? 0) > 0));
  const a = active !== null ? data[active] : null;
  const showLabel = (i: number) => !narrow || i % 2 === (data.length - 1) % 2; // every other month on phones, always the latest

  return (
    <figure className="m-0">
      <div ref={box} className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" role="group" aria-label={`${title}. Use Tab to read each value.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} shapeRendering="crispEdges" />
              <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[12px] tabular-nums">{compact(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            const top = y(d.value);
            const h = PAD.top + ih - top;
            const r = Math.min(4, h);
            const x0 = cx - bw / 2;
            const base = PAD.top + ih;
            return (
              <g
                key={d.key}
                tabIndex={0}
                role="img"
                aria-label={`${d.label}: ${format(d.value)}${d.detail ? `, ${d.detail}` : ""}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="outline-none"
              >
                <rect x={PAD.left + band * i} y={PAD.top} width={band} height={ih} fill="transparent" />
                {h > 0 && (
                  <path
                    d={`M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + bw - r} Q${x0 + bw},${top} ${x0 + bw},${top + r} V${base} Z`}
                    fill="var(--color-chart)"
                    opacity={active === null || active === i ? 1 : 0.55}
                  />
                )}
                {active === i && <rect x={PAD.left + band * i + 2} y={PAD.top - 4} width={band - 4} height={ih + 8} rx={6} fill="none" stroke="var(--color-ink)" strokeOpacity={0.25} />}
                {labelled.has(i) && active === null && (
                  <text x={cx} y={top - 8} textAnchor="middle" className="fill-ink text-[12px] font-bold tabular-nums">{compact(d.value)}</text>
                )}
                {showLabel(i) && <text x={cx} y={H - 8} textAnchor="middle" className="fill-muted text-[12px]">{d.label}</text>}
              </g>
            );
          })}
          <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + ih} y2={PAD.top + ih} stroke="var(--color-faint)" strokeWidth={1} shapeRendering="crispEdges" />
        </svg>
        {a && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-card px-3 py-2 text-[0.9rem] whitespace-nowrap shadow-[var(--shadow-card)] ring-1 ring-line"
            style={{ left: `${(Math.min(Math.max(PAD.left + band * active + band / 2, 80), W - 80) / W) * 100}%`, top: `${(Math.max(y(a.value) - 10, 8) / H) * 100}%` }}
          >
            <p className="font-bold tabular-nums">{format(a.value)}</p>
            <p className="text-muted">{a.label}{a.detail ? ` · ${a.detail}` : ""}</p>
          </div>
        )}
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-[0.95rem] font-bold text-muted">Show as a table</summary>
        <table className="mt-2 w-full text-left text-[0.95rem]">
          <thead className="text-muted"><tr><th className="py-1 font-bold">Month</th><th className="py-1 text-right font-bold">{title}</th></tr></thead>
          <tbody className="divide-y divide-line">
            {data.map((d) => <tr key={d.key}><td className="py-1">{d.label}</td><td className="tabular py-1 text-right">{format(d.value)}{d.detail ? ` (${d.detail})` : ""}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
