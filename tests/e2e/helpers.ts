import { expect, type Page } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailSummary = { ID: string; To: { Address: string }[]; Created: string; Subject: string };

/** Newest 6-digit code sent to `email` after `since` (ISO). Polls Mailpit. */
export async function latestCode(email: string, since: number): Promise<string> {
  for (let i = 0; i < 40; i += 1) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`);
    const { messages } = (await res.json()) as { messages: MailSummary[] };
    const fresh = messages.find((m) => new Date(m.Created).getTime() >= since - 2000);
    if (fresh) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)).json()) as { Text: string; HTML: string };
      const code = (msg.Text || msg.HTML).match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No sign-in code for ${email}`);
}

export async function signIn(page: Page, email: string, next = "/home") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  let since = Date.now();
  await page.getByRole("button", { name: "Email me a code" }).click();
  // Back-to-back runs can hit the one-code-per-address-per-60s limit: wait it out once.
  const wait = page.getByRole("alert").filter({ hasText: /wait \d+ seconds/ });
  const outcome = await Promise.race([
    page.getByLabel("6-digit code").waitFor().then(() => "code" as const),
    wait.waitFor().then(() => "wait" as const),
  ]);
  if (outcome === "wait") {
    const seconds = Number((await wait.textContent())?.match(/wait (\d+) seconds/)?.[1] ?? 60);
    await page.waitForTimeout((seconds + 1) * 1000);
    since = Date.now();
    await page.getByRole("button", { name: "Email me a code" }).click();
  }
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  const code = await latestCode(email, since);
  await page.getByLabel("6-digit code").fill(code); // auto-submits at 6 digits
  await page.waitForURL((u) => u.pathname === next);
}
