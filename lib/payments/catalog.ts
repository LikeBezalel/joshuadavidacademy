import "server-only";
import { accountId, keyLivemode, stripe } from "@/lib/stripe";
import type { adminClient } from "@/lib/supabase/admin";

type DB = ReturnType<typeof adminClient>;
export type CatalogRow = { productId: string; priceId: string; unitAmount: number; currency: string };

const CURRENCY = "usd";

/**
 * Make sure this course has a Stripe Product and a Price matching its current
 * price, for this account and mode (PLAN §4.3 "Product sync").
 *  - The Product is created once per (course, account, mode) and never replaced:
 *    the webhook identifies purchases by it.
 *  - A price change creates a new Price, makes it the default and archives the
 *    old one. Sessions already open on the old Price still complete (flagged
 *    price_mismatch for review, never refused).
 * Called on publish, on price/title edits of a published course, and lazily
 * by checkout, so it is self-healing.
 */
export async function ensureCatalog(db: DB, courseId: string): Promise<CatalogRow> {
  const s = stripe();
  const [acct, livemode] = [await accountId(), keyLivemode()];
  const { data: c, error } = await db.from("courses").select("id, title, subtitle, price_cents").eq("id", courseId).single();
  if (error || !c) throw new Error("course_not_found");
  const { data: row } = await db.from("stripe_catalog").select("*").eq("course_id", courseId).eq("stripe_account_id", acct).eq("livemode", livemode).maybeSingle();

  let productId = row?.stripe_product_id;
  let priceId = row?.stripe_price_id;

  if (!productId) {
    // Idempotent per course+mode, so a crash between create and insert reuses the same Product.
    const product = await s.products.create(
      {
        name: c.title,
        ...(c.subtitle ? { description: c.subtitle } : {}),
        metadata: { course_id: c.id },
        default_price_data: { currency: CURRENCY, unit_amount: c.price_cents },
      },
      { idempotencyKey: `jda-product-${c.id}-${livemode ? "live" : "test"}-${c.price_cents}` },
    );
    productId = product.id;
    priceId = typeof product.default_price === "string" ? product.default_price : product.default_price?.id;
    if (!priceId) throw new Error("stripe_price_missing");
  } else if (row && (row.unit_amount !== c.price_cents || row.currency !== CURRENCY)) {
    const price = await s.prices.create(
      { product: productId, currency: CURRENCY, unit_amount: c.price_cents, metadata: { course_id: c.id } },
      { idempotencyKey: `jda-price-${productId}-${c.price_cents}-${row.stripe_price_id}` },
    );
    await s.products.update(productId, { default_price: price.id, name: c.title });
    await s.prices.update(row.stripe_price_id, { active: false });
    priceId = price.id;
  }

  if (row?.stripe_price_id === priceId && row) {
    // Same price: keep the product name in step with the course title (cheap, idempotent).
    return { productId: row.stripe_product_id, priceId: row.stripe_price_id, unitAmount: row.unit_amount, currency: row.currency };
  }

  const { error: upErr } = await db.from("stripe_catalog").upsert({
    course_id: c.id, stripe_account_id: acct, livemode, stripe_product_id: productId!, stripe_price_id: priceId!,
    unit_amount: c.price_cents, currency: CURRENCY, updated_at: new Date().toISOString(),
  });
  if (upErr) throw upErr;
  return { productId: productId!, priceId: priceId!, unitAmount: c.price_cents, currency: CURRENCY };
}

/** Keep the Stripe product name/description in step after a title edit. */
export async function syncProductDetails(db: DB, courseId: string): Promise<void> {
  const [acct, livemode] = [await accountId(), keyLivemode()];
  const { data: row } = await db.from("stripe_catalog").select("stripe_product_id").eq("course_id", courseId).eq("stripe_account_id", acct).eq("livemode", livemode).maybeSingle();
  if (!row) return;
  const { data: c } = await db.from("courses").select("title, subtitle").eq("id", courseId).single();
  if (c) await stripe().products.update(row.stripe_product_id, { name: c.title, description: c.subtitle || "" });
}
