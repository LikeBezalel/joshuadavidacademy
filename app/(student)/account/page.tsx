import type { Metadata } from "next";
import Link from "next/link";
import { InstallApp } from "@/components/pwa/install-app";
import { EmailChange, EmailPreferences, NameForm } from "@/components/account/account-forms";
import { buttonClass } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/data/catalog";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const date = (s: string) => new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "America/New_York" });

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="card p-6 sm:p-8">
      <h2 id={id} className="mb-5 text-[1.5rem] font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

export default async function Account() {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const [{ data: profile }, { data: certs }, { data: orders }, { data: support }] = await Promise.all([
    supabase.from("profiles").select("email, full_name, marketing_opt_in, reminder_emails").eq("id", user.id).single(),
    supabase.from("certificates").select("id, course_title, certificate_number, issued_at").eq("user_id", user.id).is("revoked_at", null).order("issued_at", { ascending: false }),
    supabase.from("orders").select("id, created_at, amount_total_cents, amount_refunded_cents, currency, status, courses(title)").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("app_settings").select("value").eq("key", "support_email").maybeSingle(),
  ]);
  const supportEmail = typeof support?.value === "string" && support.value ? support.value : null;

  return (
    <div className="mx-auto max-w-3xl px-5 pt-8 pb-20 sm:px-10 sm:pt-14">
      <p className="eyebrow text-gold-deep">Account</p>
      <h1 className="mt-2 text-[clamp(2.2rem,6vw,3.4rem)] leading-[1.05] font-extrabold">Your account</h1>

      <div className="mt-10 grid gap-6">
        <InstallApp />
        <Section id="acct-profile" title="Profile">
          <div className="grid gap-8">
            <NameForm initial={profile?.full_name ?? ""} />
            <EmailChange current={profile?.email ?? user.email} />
          </div>
        </Section>

        <Section id="acct-email" title="Email">
          <EmailPreferences marketing={!!profile?.marketing_opt_in} reminders={!!profile?.reminder_emails} />
        </Section>

        <Section id="acct-certs" title="Certificates">
          {certs?.length ? (
            <ul className="divide-y divide-line">
              {certs.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-bold">{c.course_title}</p>
                    <p className="text-muted">{date(c.issued_at)} · <span className="whitespace-nowrap">{c.certificate_number}</span></p>
                  </div>
                  <Link href={`/certificates/${c.id}`} className={buttonClass("secondary", "sm")}>View</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Finish a course to receive your first certificate.</p>
          )}
        </Section>

        <Section id="acct-orders" title="Purchases">
          {orders?.length ? (
            <ul className="divide-y divide-line">
              {orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
                  <div>
                    <p className="font-bold">{o.courses?.title ?? "Course"}</p>
                    <p className="text-muted">{date(o.created_at)}</p>
                  </div>
                  <p className="tabular text-right">
                    {formatPrice(o.amount_total_cents, o.currency)}
                    {o.amount_refunded_cents > 0 && <span className="block text-[0.95rem] text-muted">{o.status === "refunded" ? "Refunded" : `${formatPrice(o.amount_refunded_cents, o.currency)} refunded`}</span>}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No purchases yet. Courses given to you by the ministry don&rsquo;t appear here.</p>
          )}
          <p className="mt-4 text-muted">Your receipt was emailed with each purchase. Need help with a payment? {supportEmail ? <>Write to <a className="font-bold underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</> : <Link className="font-bold underline" href="/support">Contact support</Link>}</p>
        </Section>

        <Section id="acct-more" title="Signing out and deleting your account">
          <form action={signOut}>
            <button className={buttonClass("primary", "md")}>Sign out</button>
          </form>
          <p className="mt-5 text-ink-soft">
            To delete your account and its data, {supportEmail ? <>email <a className="font-bold underline" href={`mailto:${supportEmail}?subject=${encodeURIComponent("Delete my account")}`}>{supportEmail}</a> from this address</> : <>contact <Link className="font-bold underline" href="/support">support</Link></>}. We&rsquo;ll confirm before anything is removed. Certificates you&rsquo;ve shared will then no longer verify.
          </p>
        </Section>
      </div>
    </div>
  );
}
