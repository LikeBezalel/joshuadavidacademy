import type { Metadata } from "next";
import Link from "next/link";
import { getPublicSettings } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Help & support", description: "Answers to common questions and how to reach the Joshua David Academy team." };

const FAQ: [string, React.ReactNode][] = [
  ["I didn't get my sign-in code.", <>Codes arrive within a minute or two. Check your spam or promotions folder, and make sure the address is spelled correctly. You can ask for a new code after a short wait; always use the newest email.</>],
  ["How do I change my email address?", <>Go to <Link href="/account">your account</Link>. We send a code to your current address and another to the new one, and both are needed, so nobody else can move your account.</>],
  ["Can I listen instead of watching?", <>Yes, when a lesson has an audio version. Open <Link href="/listen">Listen</Link>, or choose Listen on the lesson. Your place is saved whether you watch or listen.</>],
  ["Where are my courses?", <>Everything you&rsquo;ve enrolled in is in <Link href="/library">your library</Link>. If a purchase isn&rsquo;t showing after a few minutes, contact us with the email you used at checkout.</>],
  ["Can I get a refund?", <>See our <Link href="/refunds">refund policy</Link>, then contact us.</>],
  ["How do I stop reminder or news emails?", <>Use the unsubscribe link in any of those emails, or turn them off in <Link href="/account">your account</Link>. Receipts and sign-in codes are always sent.</>],
  ["How do I delete my account?", <>Email us from the address on your account and we&rsquo;ll delete it and your data, except records we must keep by law (such as payment records). Your reflections are deleted with your account.</>],
];

export default async function SupportPage() {
  const { supportEmail } = await getPublicSettings();
  return (
    <div className="mx-auto max-w-4xl px-6 pt-8 pb-10 sm:px-10">
      <p className="eyebrow text-gold-deep">We&rsquo;re here to help</p>
      <h1 className="mt-3 text-[clamp(2.8rem,8vw,5rem)] font-extrabold tracking-[-0.05em]">Help &amp; support</h1>

      <section aria-labelledby="contact-h" className="card mt-10 p-7 sm:p-10">
        <h2 id="contact-h" className="text-[1.8rem] font-extrabold">Contact us</h2>
        {supportEmail ? (
          <>
            <p className="mt-3 text-[1.15rem] text-ink-soft">Write to us and a member of the ministry team will reply, usually within two working days.</p>
            <a href={`mailto:${supportEmail}`} className="mt-6 inline-flex min-h-13 items-center rounded-full bg-ink px-7 font-display text-[1.1rem] font-semibold text-paper">{supportEmail}</a>
          </>
        ) : (
          <p className="mt-3 text-[1.15rem] text-ink-soft">Our support email will be listed here shortly. Questions about a lesson can be asked on the lesson page itself.</p>
        )}
        <p className="mt-6 text-muted">Questions about a lesson&rsquo;s teaching? Ask on the lesson page, under &ldquo;Questions&rdquo;.</p>
      </section>

      <section aria-labelledby="faq-h" className="mt-14">
        <h2 id="faq-h" className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-extrabold">Common questions</h2>
        <div className="mt-6 grid gap-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="card group p-6">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-[1.15rem] font-bold">
                {q}
                <span aria-hidden="true" className="text-[1.4rem] text-muted transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
              </summary>
              <div className="mt-3 text-[1.05rem] leading-relaxed text-ink-soft [&_a]:font-bold [&_a]:text-ink [&_a]:underline">{a}</div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
