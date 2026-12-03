import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/ui/wordmark";

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="relative z-30">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-6 sm:px-10">
        <Wordmark />
        <nav aria-label="Site" className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/courses" className="font-display hidden min-h-12 items-center rounded-full px-4 text-[1.05rem] font-semibold hover:bg-black/5 sm:inline-flex">Courses</Link>
          <Link href="/conference" className="font-display hidden min-h-12 items-center rounded-full px-4 text-[1.05rem] font-semibold hover:bg-black/5 sm:inline-flex">Conference</Link>
          {signedIn ? (
            <Link href="/home" className={buttonClass("primary", "md")}>My study</Link>
          ) : (
            <Link href="/sign-in" className={buttonClass("primary", "md")}>Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
