import type { Metadata } from "next";
import { ColumnChart } from "@/components/admin/charts/column-chart";
import { StatTile } from "@/components/admin/charts/stat-tile";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { getAnalytics } from "@/lib/data/analytics";

export const metadata: Metadata = { title: "Analytics" };

export default async function Analytics({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const actor = await requireAdmin("/admin/analytics");
  const { course } = await searchParams;
  const a = await getAnalytics(actor, course);
  const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: a.currency.toUpperCase(), maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
  const count = (n: number) => new Intl.NumberFormat("en-US", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
  const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);
  const f = a.funnel;
  const fTitle = a.rows.find((r) => r.id === f?.courseId)?.title;

  return (
    <>
      <AdminHeader title="Analytics">
        Last 30 days compared with the 30 before.{a.mode === "test" && <> <StatusPill tone="warn">Stripe test mode</StatusPill> revenue shows test purchases only.</>}
      </AdminHeader>
      <div className="grid grid-cols-1 gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {a.stats.map((s) => <StatTile key={s.label} label={s.label} value={s.value} previous={s.previous} display={s.format === "money" ? money : count} />)}
        </div>

        <Panel title="Revenue by month" id="an-rev">
          <p className="-mt-2 mb-4 text-[0.95rem] text-muted">After refunds, last 12 months.</p>
          <ColumnChart title="Revenue" currency={a.currency} data={a.months.map((m) => ({ key: m.key, label: m.label, value: m.cents, detail: `${m.orders} ${m.orders === 1 ? "order" : "orders"}` }))} />
        </Panel>

        <Panel title="Courses" id="an-courses">
          <ul className="divide-y divide-line sm:hidden">
            {a.rows.map((r) => (
              <li key={r.id} className="py-4">
                <p className="font-bold">{r.title} {r.status === "archived" && <StatusPill tone="muted">Archived</StatusPill>}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.95rem]">
                  {([["Students", count(r.active)], ["Revenue", money(r.netCents)], ["Bought", count(r.purchased)], ["Given", count(r.granted)], ["Finished", `${count(r.completed)} (${pct(r.completionRate)})`]] as const).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="tabular">{v}</dd></div>
                  ))}
                </dl>
              </li>
            ))}
            {!a.rows.length && <li className="py-6 text-center text-muted">No published courses yet.</li>}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[40rem] text-left">
              <thead className="text-[0.9rem] text-muted">
                <tr>
                  <th className="py-2 pr-4 font-bold">Course</th>
                  <th className="py-2 pr-4 text-right font-bold">Students</th>
                  <th className="py-2 pr-4 text-right font-bold">Bought</th>
                  <th className="py-2 pr-4 text-right font-bold">Given</th>
                  <th className="py-2 pr-4 text-right font-bold">Finished</th>
                  <th className="py-2 text-right font-bold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {a.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-bold">{r.title} {r.status === "archived" && <StatusPill tone="muted">Archived</StatusPill>}</td>
                    <td className="tabular py-3 pr-4 text-right">{count(r.active)}</td>
                    <td className="tabular py-3 pr-4 text-right">{count(r.purchased)}</td>
                    <td className="tabular py-3 pr-4 text-right">{count(r.granted)}</td>
                    <td className="tabular py-3 pr-4 text-right">{count(r.completed)} <span className="text-muted">({pct(r.completionRate)})</span></td>
                    <td className="tabular py-3 text-right">{money(r.netCents)}</td>
                  </tr>
                ))}
                {!a.rows.length && <tr><td colSpan={6} className="py-6 text-center text-muted">No published courses yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>

        {f && (
          <Panel title="Where students stop" id="an-funnel">
            <form className="-mt-2 mb-5 flex flex-wrap items-center gap-3">
              <label htmlFor="an-course" className="text-[0.95rem] text-muted">Course</label>
              <select id="an-course" name="course" defaultValue={f.courseId} className="min-h-11 rounded-full border border-line bg-paper px-4">
                {a.rows.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
              <button className="min-h-11 rounded-full bg-ink px-5 font-bold text-paper">Show</button>
            </form>
            <p className="mb-4 text-[0.95rem] text-muted">Of the {count(f.enrolled)} {f.enrolled === 1 ? "student" : "students"} with access to {fTitle}, how many finished each lesson.</p>
            {f.lessons.length ? (
              <ol className="grid gap-3">
                {f.lessons.map((l) => {
                  const share = f.enrolled ? l.completed / f.enrolled : 0;
                  return (
                    <li key={l.number} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-center sm:gap-4">
                      <p className="truncate text-[0.95rem]"><span className="text-muted">{l.number}.</span> {l.title}</p>
                      <div className="flex items-center gap-3">
                        <div className="h-4 min-w-0 flex-1" aria-hidden="true">
                          <div className="h-full rounded-r-[4px] bg-chart" style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }} />
                        </div>
                        <p className="tabular w-28 shrink-0 text-right text-[0.95rem]"><span className="font-bold">{count(l.completed)}</span> <span className="text-muted">({pct(f.enrolled ? share : null)})</span></p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-muted">This course has no published lessons.</p>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
