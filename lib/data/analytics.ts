import "server-only";
import type { SessionUser } from "@/lib/auth";
import { keyLivemode, stripeConfigured } from "@/lib/stripe";
import { adminClient } from "@/lib/supabase/admin";

const TZ = "America/New_York";

export type Stat = { label: string; value: number; previous: number; format: "money" | "count" };
export type MonthPoint = { key: string; label: string; cents: number; orders: number };
export type CourseRow = { id: string; title: string; status: string; active: number; purchased: number; granted: number; completed: number; completionRate: number | null; netCents: number };
export type LessonFunnel = { courseId: string; enrolled: number; lessons: { number: number; title: string; completed: number }[] };

/**
 * Admin analytics. All aggregation happens in SQL (analytics_* functions),
 * so numbers stay exact past PostgREST's row cap. Revenue is net of refunds
 * and limited to the current Stripe mode.
 */
export async function getAnalytics(actor: SessionUser, funnelCourseId?: string) {
  const db = adminClient();
  const live = stripeConfigured() ? keyLivemode() : null;
  const args = { p_actor: actor.id, p_livemode: live as boolean };
  const [{ data: s, error: se }, { data: monthly, error: me }, { data: courses, error: ce }] = await Promise.all([
    db.rpc("analytics_summary", args),
    db.rpc("analytics_monthly_revenue", { ...args, p_months: 12 }),
    db.rpc("analytics_courses", args),
  ]);
  if (se || me || ce) throw se ?? me ?? ce;
  const sum = (s ?? {}) as Record<string, number | string | null>;
  const currency = typeof sum.currency === "string" ? sum.currency : "usd";
  const n = (k: string) => Number(sum[k] ?? 0);

  const stats: Stat[] = [
    { label: "Revenue", value: n("revenue_30"), previous: n("revenue_prev"), format: "money" },
    { label: "New enrollments", value: n("enrollments_30"), previous: n("enrollments_prev"), format: "count" },
    { label: "Active students", value: n("active_30"), previous: n("active_prev"), format: "count" },
    { label: "Certificates issued", value: n("certificates_30"), previous: n("certificates_prev"), format: "count" },
  ];

  // Last 12 calendar months in the ministry's time zone, oldest first, zero-filled.
  const nowParts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date()).split("-").map(Number);
  const months: MonthPoint[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(nowParts[0]!, nowParts[1]! - 1 - i, 15));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const rows = (monthly ?? []).filter((m) => m.month === key && m.currency === currency);
    months.push({
      key,
      label: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) + (d.getUTCMonth() === 0 || i === 11 ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ""),
      cents: rows.reduce((t, r) => t + Number(r.net_cents), 0),
      orders: rows.reduce((t, r) => t + Number(r.orders), 0),
    });
  }

  const rows: CourseRow[] = (courses ?? []).map((c) => ({
    id: c.course_id,
    title: c.title,
    status: c.status,
    active: Number(c.active),
    purchased: Number(c.purchased),
    granted: Number(c.granted),
    completed: Number(c.completed),
    completionRate: Number(c.active) ? Math.min(1, Number(c.completed) / Number(c.active)) : null,
    netCents: Number(c.net_cents),
  }));

  const fc = rows.find((r) => r.id === funnelCourseId) ?? rows[0];
  let funnel: LessonFunnel | null = null;
  if (fc) {
    const { data: lessons, error } = await db.rpc("analytics_lesson_completion", { p_actor: actor.id, p_course: fc.id });
    if (error) throw error;
    funnel = { courseId: fc.id, enrolled: fc.active, lessons: (lessons ?? []).map((l, i) => ({ number: i + 1, title: l.title, completed: Number(l.completed) })) };
  }

  return { stats, months, currency, rows, funnel, mode: live === null ? null : live ? ("live" as const) : ("test" as const) };
}
