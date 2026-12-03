export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card flex flex-col justify-between p-6 sm:p-7">
      <p className="text-[1.05rem] font-bold text-muted">{label}</p>
      <p className="font-display tabular mt-6 text-[clamp(3rem,7vw,4.6rem)] leading-none font-extrabold tracking-[-0.05em]">{value}</p>
      {hint && <p className="mt-2 text-[0.95rem] text-muted">{hint}</p>}
    </div>
  );
}
