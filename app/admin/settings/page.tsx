import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings";
import { AdminHeader, Panel, StatusPill } from "@/components/admin/ui";
import { bunnyConfigured } from "@/lib/bunny";
import { publicEnv } from "@/lib/env";
import { checkPromotionCode } from "@/lib/payments/promo";
import { keyLivemode, stripeConfigured } from "@/lib/stripe";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Settings" };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const has = (name: string) => !!process.env[name];

export default async function Settings() {
  const db = adminClient();
  const { data } = await db.from("app_settings").select("key, value");
  const v = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  const promo = str(v.conference_promo_code);
  const promoCheck = promo ? await checkPromotionCode(promo).catch(() => null) : null;

  const checks: { name: string; ok: boolean; detail: string }[] = [
    { name: "Stripe", ok: stripeConfigured(), detail: stripeConfigured() ? `${keyLivemode() ? "Live" : "Test"} mode${has("STRIPE_WEBHOOK_SECRET") ? ", webhook secret set" : ", webhook secret missing"}` : "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET not set; enrollment shows “opens soon”" },
    { name: "Bunny Stream", ok: bunnyConfigured(), detail: bunnyConfigured() ? "Video uploads and playback ready" : "Library ID / keys not set; video upload is disabled" },
    { name: "Resend", ok: has("RESEND_API_KEY") && has("EMAIL_FROM"), detail: has("RESEND_API_KEY") ? `Sending${has("RESEND_WEBHOOK_SECRET") ? "; delivery webhook set" : "; delivery webhook secret missing"}` : "Not set; emails wait in the queue" },
    { name: "Scheduled jobs", ok: has("CRON_SECRET"), detail: has("CRON_SECRET") ? "Email queue and payment reconciliation run on schedule (production only)" : "CRON_SECRET not set" },
    { name: "Unsubscribe links", ok: has("EMAIL_LINK_SIGNING_SECRET"), detail: has("EMAIL_LINK_SIGNING_SECRET") ? "Own signing secret" : "Using a fallback secret; set EMAIL_LINK_SIGNING_SECRET before launch" },
    { name: "Staging email guard", ok: true, detail: has("EMAIL_ALLOWLIST") ? "On: only allow-listed addresses receive mail" : "Off (every address receives mail)" },
    { name: "Pre-launch gate", ok: true, detail: has("PRELAUNCH_ACCESS_CODE") ? "On: visitors need the access code" : "Off: the site is public" },
  ];

  return (
    <>
      <AdminHeader title="Settings">Site address: {publicEnv.siteUrl}</AdminHeader>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel title="Platform" id="st-h">
          <SettingsForm initial={{ support_email: str(v.support_email), quizzes_enabled: v.quizzes_enabled === true, conference_promo_code: promo }} />
          {promoCheck?.status === "ok" && (
            <p className="mt-5 text-[0.95rem] text-muted">
              Stripe: <span className="font-bold text-ink">{promoCheck.code}</span> {promoCheck.active ? <StatusPill tone="ok">Active</StatusPill> : <StatusPill tone="bad">Inactive</StatusPill>}
              {promoCheck.discount && ` · ${promoCheck.discount}`} · used {promoCheck.timesRedeemed}{promoCheck.maxRedemptions ? ` of ${promoCheck.maxRedemptions}` : ""} times
              {promoCheck.expiresAt && ` · expires ${new Date(promoCheck.expiresAt * 1000).toLocaleDateString("en-US", { dateStyle: "medium" })}`}
            </p>
          )}
          {promoCheck?.status === "not_found" && <p className="mt-5 font-bold text-danger">Stripe no longer has the code {promo}. Students can&rsquo;t use it.</p>}
        </Panel>
        <Panel title="Connections" id="st-conn">
          <ul className="grid gap-4">
            {checks.map((c) => (
              <li key={c.name}>
                <p className="font-bold">{c.name} {c.ok ? <StatusPill tone="ok">Ready</StatusPill> : <StatusPill tone="warn">Not set</StatusPill>}</p>
                <p className="text-[0.95rem] text-muted">{c.detail}</p>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[0.95rem] text-muted">Keys are set in the hosting environment, never here. This page only shows whether each one is present.</p>
        </Panel>
      </div>
    </>
  );
}
