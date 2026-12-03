"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markReviewed, refundOrder } from "@/app/admin/orders/actions";
import { Button } from "@/components/ui/button";
import { useResult } from "./use-result";

export function OrderActions({ id, refundable, needsReview, remainingCents }: { id: string; refundable: boolean; needsReview: boolean; remainingCents: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {refundable && remainingCents > 0 && (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => {
          const v = window.prompt(`Refund amount in dollars (up to ${(remainingCents / 100).toFixed(2)}). Leave as is for a full refund. A full refund removes the student's access.`, (remainingCents / 100).toFixed(2));
          if (v === null) return;
          const cents = Math.round(Number(v) * 100);
          if (!Number.isFinite(cents) || cents <= 0) return setMsg({ ok: false, text: "Enter an amount." });
          start(async () => {
            const r = await refundOrder(id, cents >= remainingCents ? null : cents);
            setMsg(r.ok ? { ok: true, text: "Refund sent. Access updates in a moment." } : { ok: false, text: r.error });
            router.refresh();
          });
        }}>Refund</Button>
      )}
      {needsReview && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
          const note = window.prompt("Mark as reviewed. Optional note:");
          if (note === null) return;
          start(async () => { const r = await markReviewed(id, note); if (!r.ok) setMsg({ ok: false, text: r.error }); router.refresh(); });
        }}>Mark reviewed</Button>
      )}
      {msg}
    </div>
  );
}
