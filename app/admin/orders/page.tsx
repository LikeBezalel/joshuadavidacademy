import type { Metadata } from "next";
import Link from "next/link";
import { OrderActions } from "@/components/admin/orders";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/data/catalog";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Orders" };

const REVIEW: Record<string, string> = {
  already_enrolled: "Second purchase of a course they already had — refund this one",
  price_mismatch: "Paid a different price than the current one (price changed during checkout)",
  product_mismatch: "Paid for a product that doesn't match this course",
  unknown_user: "The account was deleted before payment arrived — refund",
  multiple_disputes: "More than one dispute on this payment",
  access_transferred: "Access moved to this order",
};
const PAGE = 50;

export default async function Orders({ searchParams }: { searchParams: Promise<{ review?: string; page?: string }> }) {
  const sp = await searchParams;
  const review = sp.review === "1";
  const page = Math.max(1, Number(sp.page) || 1);
  const db = adminClient();
  let q = db.from("orders").select("id, created_at, user_id, amount_total_cents, amount_refunded_cents, amount_discount_cents, promotion_code, currency, status, livemode, needs_review, review_reason, dispute_status, stripe_payment_intent_id, courses(title), profiles(full_name, email)", { count: "exact" });
  if (review) q = q.eq("needs_review", true);
  const { data: orders, count } = await q.order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const date = (s: string) => new Date(s).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });

  return (
    <>
      <AdminHeader title="Orders">Purchases through Stripe. Refunds are sent to Stripe; access updates automatically when Stripe confirms.</AdminHeader>
      <nav aria-label="Filter" className="mb-6 flex gap-2">
        <Link href="/admin/orders" aria-current={!review ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-5 font-bold ${!review ? "bg-ink text-paper" : "border border-line hover:bg-cream"}`}>All</Link>
        <Link href="/admin/orders?review=1" aria-current={review ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-5 font-bold ${review ? "bg-ink text-paper" : "border border-line hover:bg-cream"}`}>Needs review</Link>
      </nav>
      <Panel>
        <ul className="divide-y divide-line">
          {(orders ?? []).map((o) => (
            <li key={o.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1fr)] md:items-center">
              <div className="min-w-0">
                <p className="font-bold">{o.courses?.title}</p>
                <p className="text-[0.9rem] text-muted">
                  {o.user_id ? <Link className="underline" href={`/admin/students/${o.user_id}`}>{o.profiles?.full_name || o.profiles?.email}</Link> : "Deleted account"} · {date(o.created_at)}
                  {o.promotion_code && ` · code ${o.promotion_code}`}
                </p>
                {o.needs_review && <p className="mt-1 text-[0.9rem] font-bold text-danger">{REVIEW[o.review_reason ?? ""] ?? o.review_reason ?? "Needs review"}</p>}
              </div>
              <div className="text-left md:text-right">
                <p className="tabular font-bold">{formatPrice(o.amount_total_cents, o.currency)}</p>
                {o.amount_refunded_cents > 0 && <p className="tabular text-[0.9rem] text-muted">−{formatPrice(o.amount_refunded_cents, o.currency)} refunded</p>}
                <span className="mt-1 inline-flex flex-wrap gap-1">
                  <StatusPill tone={o.status === "paid" ? "ok" : o.status === "refunded" ? "muted" : "warn"}>{o.status.replace(/_/g, " ")}</StatusPill>
                  {o.dispute_status && <StatusPill tone="bad">dispute: {o.dispute_status.replace(/_/g, " ")}</StatusPill>}
                  {!o.livemode && <StatusPill tone="muted">test</StatusPill>}
                </span>
              </div>
              <div className="md:justify-self-end">
                <OrderActions id={o.id} refundable={!!o.stripe_payment_intent_id} needsReview={o.needs_review} remainingCents={o.amount_total_cents - o.amount_refunded_cents} />
              </div>
            </li>
          ))}
          {!orders?.length && <li className="py-6 text-center text-muted">{review ? "Nothing needs review." : "No orders yet."}</li>}
        </ul>
        {(count ?? 0) > PAGE && (
          <nav aria-label="Pages" className="mt-5 flex gap-4">
            {page > 1 && <Link className="font-bold underline" href={`/admin/orders?${new URLSearchParams({ ...(review ? { review: "1" } : {}), page: String(page - 1) })}`}>← Newer</Link>}
            {page * PAGE < (count ?? 0) && <Link className="font-bold underline" href={`/admin/orders?${new URLSearchParams({ ...(review ? { review: "1" } : {}), page: String(page + 1) })}`}>Older →</Link>}
          </nav>
        )}
      </Panel>
    </>
  );
}
