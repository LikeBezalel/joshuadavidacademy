"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { retryEmail } from "@/app/admin/emails/actions";
import { useResult } from "@/components/admin/use-result";
import { Button } from "@/components/ui/button";

export function RetryEmailButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => {
        const r = await retryEmail(id);
        setMsg(r.ok ? { ok: true, text: "Queued again." } : { ok: false, text: r.error });
        router.refresh();
      })}>Retry</Button>
      {msg}
    </span>
  );
}
