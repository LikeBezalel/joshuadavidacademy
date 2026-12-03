import "server-only";
import type Stripe from "stripe";
import { stripe, stripeConfigured } from "@/lib/stripe";

export type PromoCheck =
  | { status: "not_configured" }
  | { status: "not_found" }
  | { status: "ok"; code: string; active: boolean; expiresAt: number | null; timesRedeemed: number; maxRedemptions: number | null; discount: string | null };

/**
 * Look up a Dashboard-created promotion code by its customer-facing code
 * (case-insensitive `code` filter on List promotion codes). Used so the
 * conference page never advertises a code Stripe won't accept.
 */
export async function checkPromotionCode(code: string, client?: Stripe): Promise<PromoCheck> {
  if (!client && !stripeConfigured()) return { status: "not_configured" };
  const s = client ?? stripe();
  const list = await s.promotionCodes.list({ code, limit: 10, expand: ["data.promotion.coupon"] });
  const pc = list.data.find((p) => p.active) ?? list.data[0];
  if (!pc) return { status: "not_found" };
  const coupon = typeof pc.promotion?.coupon === "object" ? pc.promotion.coupon : null;
  const discount = coupon?.percent_off
    ? `${coupon.percent_off}% off`
    : coupon?.amount_off
      ? `${new Intl.NumberFormat("en-US", { style: "currency", currency: (coupon.currency ?? "usd").toUpperCase() }).format(coupon.amount_off / 100)} off`
      : null;
  return { status: "ok", code: pc.code, active: pc.active && (!pc.expires_at || pc.expires_at * 1000 > Date.now()), expiresAt: pc.expires_at, timesRedeemed: pc.times_redeemed, maxRedemptions: pc.max_redemptions, discount };
}
