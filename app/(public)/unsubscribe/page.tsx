import type { Metadata } from "next";
import { ButtonLink, buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Email preferences", robots: { index: false } };

const NAMES = { announcements: "news about new courses", reminders: "study reminders" } as const;

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const list = sp.list === "announcements" || sp.list === "reminders" ? sp.list : null;
  const done = sp.done === "announcements" || sp.done === "reminders" ? sp.done : null;
  return (
    <div className="mx-auto max-w-xl px-6 pt-10 pb-20 sm:px-10">
      <h1 className="text-[clamp(2.2rem,6vw,3.4rem)] font-extrabold">Email preferences</h1>
      {done ? (
        <div role="status" className="mt-5 grid gap-6">
          <p className="text-[1.2rem]">Done. You won&rsquo;t receive {NAMES[done]} anymore. Receipts and answers to your questions still arrive.</p>
          <ButtonLink href="/account" variant="secondary">Manage all email settings</ButtonLink>
        </div>
      ) : sp.error || !list || !sp.u || !sp.t ? (
        <p role="alert" className="mt-5 text-[1.2rem]">This link didn&rsquo;t work. You can change your email settings from your account page after signing in.</p>
      ) : (
        <form method="post" action={`/api/unsubscribe?${new URLSearchParams({ list, u: sp.u, t: sp.t })}`} className="mt-5 grid gap-6">
          <input type="hidden" name="confirm" value="1" />
          <p className="text-[1.2rem]">Stop receiving {NAMES[list]} from Joshua David Academy?</p>
          <button className={buttonClass("primary", "lg")}>Unsubscribe</button>
        </form>
      )}
    </div>
  );
}
