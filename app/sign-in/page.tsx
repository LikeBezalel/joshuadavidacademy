import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CodeSignIn } from "@/components/auth/code-sign-in";
import { CourseArt } from "@/components/course/course-art";
import { Wordmark } from "@/components/ui/wordmark";
import { safeNextPath } from "@/lib/access/gate";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; source?: string }> }) {
  const { next, source: rawSource } = await searchParams;
  const source = rawSource === "conference" ? "conference" : undefined;
  const nextPath = safeNextPath(next, "/home");
  if (await getSessionUser()) redirect(nextPath);
  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="flex flex-col px-6 pt-8 pb-12 sm:px-12">
        <Wordmark />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <p className="eyebrow text-gold-deep">{source ? "Welcome, conference guest" : "Welcome"}</p>
          <h1 className="mt-3 text-[clamp(2.8rem,8vw,4.5rem)] font-extrabold">{source ? "Watch free" : "Sign in"}</h1>
          <p className="mt-4 mb-10 text-[1.15rem] text-muted">{source ? "Enter your email to create your free account. We’ll send a 6-digit code — no password needed." : "Continue where you left off and grow deeper in your faith."}</p>
          <CodeSignIn next={nextPath} source={source} />
        </div>
      </section>
      <aside className="relative hidden overflow-hidden rounded-l-[var(--radius-panel)] lg:block" aria-hidden="true">
        <CourseArt title="" slug="sign-in-landscape" theme="gold" showTitle={false} className="absolute inset-0" />
        <div className="absolute inset-x-12 bottom-12">
          <p className="font-display text-[3.25rem] leading-[0.95] font-bold tracking-[-0.04em] text-[#1d160c]">Modern study.<br />Timeless truth.</p>
        </div>
      </aside>
    </main>
  );
}
