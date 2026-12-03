"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction, audit, dbMessage, type AdminResult } from "@/lib/admin";
import { checkPromotionCode } from "@/lib/payments/promo";

const Settings = z.object({
  support_email: z.union([z.literal(""), z.email("Enter a valid support email address.")]).transform((e) => e.trim().toLowerCase()),
  quizzes_enabled: z.boolean(),
  conference_promo_code: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/, "Promotion codes use only letters, numbers, dashes and underscores."),
});
export type SettingsInput = z.input<typeof Settings>;

/** Save platform settings (non-secret). Each change is audited with old → new. */
export async function saveSettings(input: SettingsInput): Promise<AdminResult<{ warning?: string }>> {
  const p = Settings.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Please check the form." };
  return adminAction(async ({ actor, db }) => {
    let warning: string | undefined;
    if (p.data.conference_promo_code) {
      const check = await checkPromotionCode(p.data.conference_promo_code).catch(() => null);
      if (!check) return { ok: false, error: "Couldn't reach Stripe to check the promotion code. Try again." };
      if (check.status === "not_found") return { ok: false, error: `Stripe has no promotion code “${p.data.conference_promo_code}”. Create it in the Stripe Dashboard first (Products → Coupons).` };
      if (check.status === "ok" && !check.active) return { ok: false, error: `The promotion code “${check.code}” exists but isn't active (or has expired) in Stripe.` };
      if (check.status === "not_configured") warning = "Stripe isn't connected here, so the promotion code wasn't checked.";
    }
    const { data: current } = await db.from("app_settings").select("key, value").in("key", Object.keys(p.data));
    const before = Object.fromEntries((current ?? []).map((r) => [r.key, r.value]));
    const changed = Object.entries(p.data).filter(([k, v]) => JSON.stringify(before[k]) !== JSON.stringify(v));
    for (const [key, value] of changed) {
      const { error } = await db.from("app_settings").upsert({ key, value, updated_by: actor.id, updated_at: new Date().toISOString() });
      if (error) return { ok: false, error: dbMessage(error) };
      await audit(db, actor, "settings.update", "setting", key, { from: before[key] ?? null, to: value });
    }
    revalidatePath("/", "layout");
    return { ok: true, data: { warning } };
  });
}
