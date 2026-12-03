import "server-only";
import Stripe from "stripe";
import { required } from "@/lib/env";

/**
 * Stripe client (stripe-node 23.2.0, API version 2026-11-18.endive pinned by
 * the SDK). Keys come only from the environment; nothing account-specific is
 * hard-coded. See docs/INTEGRATIONS.md for the verified behaviour we rely on.
 */
let client: Stripe | null = null;

export function stripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

/**
 * Selling needs the webhook secret too: webhooks are what grant access, so a
 * secret key alone must not open checkout (payments would never fulfil).
 */
export function canSell(): boolean {
  return stripeConfigured() && !!process.env.STRIPE_WEBHOOK_SECRET;
}

export function stripe(): Stripe {
  client ??= new Stripe(required("STRIPE_SECRET_KEY"), {
    maxNetworkRetries: 2,
    appInfo: { name: "Joshua David Academy" },
  });
  return client;
}

/** Test or live, from the key itself (sk_/rk_ + live_/test_). */
export function keyLivemode(key = process.env.STRIPE_SECRET_KEY ?? ""): boolean {
  return /^(sk|rk)_live_/.test(key);
}

let account: Promise<string> | null = null;
/** The Stripe account these keys belong to (recorded on every order and catalog row). */
export function accountId(): Promise<string> {
  account ??= stripe().accounts.retrieveCurrent().then((a) => a.id, (e) => { account = null; throw e; });
  return account;
}

/** Stripe's documented minimum charge for USD is $0.50; we require whole-dollar-ish sanity. */
export const MIN_PRICE_CENTS = 100;
