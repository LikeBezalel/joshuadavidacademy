import type { Metadata } from "next";
import { CheckoutStatus } from "@/components/checkout/status";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * After Stripe Checkout. This page NEVER grants access: it only watches for the
 * enrollment the webhook creates (the student's own rows, via RLS).
 */
export default async function CheckoutSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  await requireUser(`/checkout/success${session_id ? `?session_id=${encodeURIComponent(session_id)}` : ""}`);
  return (
    <div className="mx-auto max-w-2xl px-6 pt-10 pb-20 text-center sm:px-10">
      <CheckoutStatus sessionId={session_id ?? null} />
    </div>
  );
}
