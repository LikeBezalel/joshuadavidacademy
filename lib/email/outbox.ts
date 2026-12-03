import "server-only";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { required } from "@/lib/env";
import type { adminClient } from "@/lib/supabase/admin";
import { buildEmail, Unbuildable } from "./build";

type DB = ReturnType<typeof adminClient>;

export type Outgoing = { to: string; subject: string; html: string; text: string; headers?: Record<string, string>; idempotencyKey: string; tag: string };
export type SendResult = { ok: true; id: string } | { ok: false; retryable: boolean; error: string };
export interface Sender { name: string; send(m: Outgoing): Promise<SendResult> }

// Resend error codes (resend.com/docs/api-reference/errors) that are worth retrying.
const RETRYABLE = new Set(["rate_limit_exceeded", "concurrent_idempotent_requests", "application_error", "internal_server_error", "monthly_quota_exceeded", "daily_quota_exceeded"]);

export function resendSender(): Sender {
  const resend = new Resend(required("RESEND_API_KEY"));
  const from = required("EMAIL_FROM");
  return {
    name: "resend",
    async send(m) {
      try {
        const { data, error } = await resend.emails.send(
          { from, to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers, tags: [{ name: "kind", value: m.tag }] },
          { idempotencyKey: m.idempotencyKey }, // 24 h, so a retried job never sends twice
        );
        if (error) return { ok: false, retryable: RETRYABLE.has(error.name) || (error.statusCode ?? 500) >= 500, error: `${error.name}: ${error.message}` };
        return { ok: true, id: data.id };
      } catch (e) {
        return { ok: false, retryable: true, error: `network: ${e instanceof Error ? e.message : String(e)}` };
      }
    },
  };
}

/** Local development: deliver into the local Mailpit inbox via its send API. */
export function mailpitSender(base = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324"): Sender {
  return {
    name: "mailpit",
    async send(m) {
      const res = await fetch(`${base}/api/v1/send`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ From: { Email: "hello@joshuadavidacademy.test", Name: "Joshua David Academy" }, To: [{ Email: m.to }], Subject: m.subject, HTML: m.html, Text: m.text, Headers: m.headers ?? {}, Tags: [m.tag] }),
      }).catch(() => null);
      if (!res?.ok) return { ok: false, retryable: true, error: `mailpit_${res?.status ?? "down"}` };
      const j = (await res.json()) as { ID?: string };
      return { ok: true, id: `mailpit_${j.ID ?? crypto.randomUUID()}` };
    },
  };
}

export function defaultSender(): Sender | null {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return resendSender();
  if (process.env.NODE_ENV !== "production" && /^(http:\/\/)?(127\.0\.0\.1|localhost)/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) return mailpitSender();
  return null;
}

export type OutboxReport = { claimed: number; sent: number; retried: number; failed: number; suppressed: number };

/** Staging guard: with EMAIL_ALLOWLIST set, only listed addresses / @domains get mail. */
export function allowedRecipient(to: string, list = process.env.EMAIL_ALLOWLIST): boolean {
  const entries = (list ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!entries.length) return true;
  const addr = to.trim().toLowerCase();
  return entries.some((e) => (e.startsWith("@") ? addr.endsWith(e) : addr === e));
}

/**
 * Send queued emails. Jobs are claimed with a lease (SKIP LOCKED), so
 * concurrent runs never send the same job; the job ID doubles as the Resend
 * idempotency key, so a crash after sending can't send twice. Paced under
 * Resend's default 10 requests/second per team.
 */
export async function processOutbox(db: DB, sender: Sender, limit = 50): Promise<OutboxReport> {
  const report: OutboxReport = { claimed: 0, sent: 0, retried: 0, failed: 0, suppressed: 0 };
  const { data: jobs, error } = await db.rpc("claim_email_jobs", { p_limit: limit });
  if (error) throw error;
  report.claimed = jobs?.length ?? 0;
  for (const job of jobs ?? []) {
    if (!allowedRecipient(job.to_email)) {
      await db.from("email_outbox").update({ status: "suppressed", last_error: "not_in_email_allowlist", locked_until: null }).eq("id", job.id);
      report.suppressed += 1;
      continue;
    }
    const started = Date.now();
    try {
      const built = await buildEmail(db, job);
      const html = await render(built.react);
      const text = await render(built.react, { plainText: true });
      const r = await sender.send({ to: job.to_email, subject: built.subject, html, text, headers: built.headers, idempotencyKey: `jda-email/${job.id}`, tag: job.kind });
      if (r.ok) {
        await db.rpc("complete_email_job", { p_id: job.id, p_provider_message_id: r.id });
        report.sent += 1;
      } else {
        await db.rpc("fail_email_job", { p_id: job.id, p_error: r.error, p_retryable: r.retryable });
        report[r.retryable ? "retried" : "failed"] += 1;
      }
    } catch (e) {
      const permanent = e instanceof Unbuildable;
      await db.rpc("fail_email_job", { p_id: job.id, p_error: e instanceof Error ? e.message : String(e), p_retryable: !permanent });
      report[permanent ? "failed" : "retried"] += 1;
    }
    const wait = 125 - (Date.now() - started); // ≤ 8 sends/second
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  return report;
}
