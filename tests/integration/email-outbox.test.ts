/** Email outbox worker against the local database and local Mailpit. */
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/database.types";

vi.mock("server-only", () => ({}));
process.loadEnvFile(".env.local");
const { mailpitSender, processOutbox } = await import("@/lib/email/outbox");
type Sender = import("@/lib/email/outbox").Sender;

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const MAILPIT = "http://127.0.0.1:54324";
let userId = "";
let email = "";
let courseId = "";
const ids: string[] = [];

async function enqueue(kind: string, payload: Record<string, unknown>) {
  const { data, error } = await db.from("email_outbox").insert({ kind, user_id: userId, to_email: email, dedupe_key: `itest:${crypto.randomUUID()}`, payload: payload as never }).select("id").single();
  if (error) throw error;
  ids.push(data.id);
  return data.id;
}
const job = async (id: string) => (await db.from("email_outbox").select("*").eq("id", id).single()).data!;

beforeAll(async () => {
  // Park everything already queued locally so this test only sends its own jobs.
  await db.from("email_outbox").update({ next_attempt_at: new Date(Date.now() + 864e5).toISOString() }).eq("status", "queued");
  email = `itest-mail-${Date.now()}@example.com`;
  const { data: u } = await db.auth.admin.createUser({ email, email_confirm: true });
  userId = u.user!.id;
  await db.from("profiles").update({ full_name: "Mary Tester" }).eq("id", userId);
  courseId = (await db.from("courses").select("id").eq("slug", "the-heart-of-prayer").single()).data!.id;
});
afterAll(async () => {
  if (ids.length) await db.from("email_outbox").delete().in("id", ids);
  await db.from("email_outbox").update({ next_attempt_at: new Date().toISOString() }).eq("status", "queued");
  await db.auth.admin.deleteUser(userId);
});

describe("email outbox", () => {
  it("renders and delivers an access email to Mailpit, once", async () => {
    const id = await enqueue("access_granted", { course_id: courseId });
    const r = await processOutbox(db as never, mailpitSender(MAILPIT), 10);
    expect(r).toMatchObject({ claimed: 1, sent: 1 });
    const j = await job(id);
    expect(j.status).toBe("sent");
    expect(j.provider_message_id).toMatch(/^mailpit_/);
    const search = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json() as { messages: { ID: string; Subject: string }[] };
    expect(search.messages[0]?.Subject).toBe("The Heart of Prayer is in your library");
    const msg = await (await fetch(`${MAILPIT}/api/v1/message/${search.messages[0]!.ID}`)).json() as { HTML: string; Text: string };
    expect(msg.HTML).toContain("/learn/the-heart-of-prayer");
    expect(msg.Text).toContain("Mary");
    // A second run finds nothing to send.
    expect((await processOutbox(db as never, mailpitSender(MAILPIT), 10)).claimed).toBe(0);
  });

  it("a retryable provider error re-queues with backoff; a permanent one fails", async () => {
    const id = await enqueue("access_granted", { course_id: courseId });
    let calls = 0;
    const flaky: Sender = { name: "flaky", send: async (m) => { calls += 1; expect(m.idempotencyKey).toBe(`jda-email/${id}`); return { ok: false, retryable: true, error: "rate_limit_exceeded: slow down" }; } };
    await processOutbox(db as never, flaky, 10);
    let j = await job(id);
    expect(j.status).toBe("queued");
    expect(new Date(j.next_attempt_at).getTime()).toBeGreaterThan(Date.now());
    expect(j.last_error).toContain("rate_limit");
    await db.from("email_outbox").update({ next_attempt_at: new Date().toISOString() }).eq("id", id);
    const broken: Sender = { name: "broken", send: async () => ({ ok: false, retryable: false, error: "validation_error: bad address" }) };
    await processOutbox(db as never, broken, 10);
    j = await job(id);
    expect(j.status).toBe("failed");
    expect(calls).toBe(1);
  });

  it("an email whose subject no longer exists fails permanently without sending", async () => {
    const id = await enqueue("access_granted", { course_id: "00000000-0000-4000-8000-000000000000" });
    const spy: Sender = { name: "spy", send: vi.fn() };
    await processOutbox(db as never, spy, 10);
    expect(spy.send).not.toHaveBeenCalled();
    expect((await job(id)).status).toBe("failed");
  });

  it("with EMAIL_ALLOWLIST set, other recipients are suppressed, never sent", async () => {
    const id = await enqueue("access_granted", { course_id: courseId });
    const spy: Sender = { name: "spy", send: vi.fn() };
    process.env.EMAIL_ALLOWLIST = "@ministry.test";
    try {
      expect((await processOutbox(db as never, spy, 10)).suppressed).toBe(1);
    } finally {
      delete process.env.EMAIL_ALLOWLIST;
    }
    expect(spy.send).not.toHaveBeenCalled();
    expect(await job(id)).toMatchObject({ status: "suppressed", last_error: "not_in_email_allowlist" });
  });

  it("announcements carry one-click unsubscribe headers and respect the opt-in", async () => {
    const { data: an } = await db.from("announcements").insert({ subject: "A new course is here", body: "First paragraph.\n\nSecond paragraph.", course_id: courseId }).select("id").single();
    const optedOut = await enqueue("announcement", { announcement_id: an!.id });
    const seen: Record<string, string>[] = [];
    const cap: Sender = { name: "cap", send: async (m) => { seen.push(m.headers ?? {}); return { ok: true, id: crypto.randomUUID() }; } };
    await processOutbox(db as never, cap, 10);
    expect((await job(optedOut)).status).toBe("suppressed"); // marketing_opt_in is false by default
    await db.from("profiles").update({ marketing_opt_in: true }).eq("id", userId);
    const optedIn = await enqueue("announcement", { announcement_id: an!.id });
    await processOutbox(db as never, cap, 10);
    expect((await job(optedIn)).status).toBe("sent");
    expect(seen[0]?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(seen[0]?.["List-Unsubscribe"]).toMatch(/\/api\/unsubscribe\?list=announcements&u=.+&t=/);
    await db.from("announcements").delete().eq("id", an!.id);
  });
});
