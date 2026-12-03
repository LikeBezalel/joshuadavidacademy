"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { correctCertificateName, restoreCertificate, revokeCertificate } from "@/app/admin/certificates/actions";
import { field } from "@/components/admin/ui";
import { useResult } from "@/components/admin/use-result";
import { Button } from "@/components/ui/button";

export function CertificateControls({ id, name, revoked }: { id: string; name: string; revoked: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [pending, start] = useTransition();
  const [setMsg, msg] = useResult();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: done } : { ok: false, text: r.error ?? "Something went wrong." });
      if (r.ok) {
        setEditing(false);
        router.refresh();
      }
    });

  if (editing) {
    return (
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => correctCertificateName(id, value), "Name corrected."); }}>
        <label className="sr-only" htmlFor={`cn-${id}`}>Name on the certificate</label>
        <input id={`cn-${id}`} className={`${field} min-w-48 flex-1`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} required autoFocus />
        <Button size="sm" type="submit" disabled={pending}>Save name</Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => { setEditing(false); setValue(name); }}>Cancel</Button>
        <div className="w-full">{msg}</div>
      </form>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Correct name</Button>
      {revoked ? (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
          const note = window.prompt("Restore this certificate? Optional note for the record:");
          if (note !== null) run(() => restoreCertificate(id, note), "Certificate restored.");
        }}>Restore</Button>
      ) : (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
          const reason = window.prompt("Revoke this certificate? The public check will show it as revoked. Reason (shown to the student):");
          if (reason !== null) run(() => revokeCertificate(id, reason), "Certificate revoked.");
        }}>Revoke</Button>
      )}
      {msg}
    </span>
  );
}
