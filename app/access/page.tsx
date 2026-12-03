import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/ui/wordmark";
import { safeNextPath } from "@/lib/access/gate";

export const metadata: Metadata = { title: "Preview access", robots: { index: false, follow: false } };

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main id="main" className="flex min-h-dvh flex-col px-6 pt-8 pb-12 sm:px-12">
      <Wordmark href={null} />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <p className="eyebrow text-gold-deep">Coming soon</p>
        <h1 className="mt-3 text-[clamp(2.6rem,8vw,4rem)] font-extrabold">Preview access</h1>
        <p className="mt-4 mb-8 text-[1.15rem] text-muted">The academy opens soon. Enter the preview code you were given.</p>
        <form method="post" action="/api/access" className="space-y-5">
          <input type="hidden" name="next" value={safeNextPath(next, "/")} />
          <div>
            <label htmlFor="code" className="text-[1.05rem] font-bold">Preview code</label>
            <input id="code" name="code" type="password" autoComplete="off" required autoFocus
              aria-invalid={!!error} aria-describedby={error ? "access-error" : undefined}
              className="mt-2 block min-h-14 w-full rounded-2xl border border-line bg-card px-5 text-[1.15rem] focus:border-ink focus:outline-none" />
          </div>
          {error && <p id="access-error" role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-danger">That code didn&apos;t match. Please try again.</p>}
          <Button type="submit" size="lg" className="w-full">Continue</Button>
        </form>
      </div>
    </main>
  );
}
