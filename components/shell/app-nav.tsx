"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeadphonesIcon, HomeIcon, LibraryIcon, SearchIcon, UserIcon } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/wordmark";

/** A fan of covers: the course showcase on the homepage. */
function CoursesIcon({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <rect x="8.5" y="4" width="7" height="11" rx="1.2" />
      <path d="M6.2 7.2 3.8 8l2.9 9.6 5.3-1.6M17.8 7.2l2.4.8-2.9 9.6-5.3-1.6" />
    </svg>
  );
}

const tabs = [
  { href: "/home", label: "Home", Icon: HomeIcon },
  { href: "/", label: "Courses", Icon: CoursesIcon },
  { href: "/library", label: "Library", Icon: LibraryIcon },
  { href: "/listen", label: "Listen", Icon: HeadphonesIcon },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop/tablet: pill nav (mockup). Phones: labelled bottom tab bar. */
export function AppNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <>
      <header className="sticky top-0 z-40 bg-cream/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-5 sm:px-10">
          <Wordmark href="/home" />
          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
            {tabs.map((t) => (
              <Link key={t.href} href={t.href} aria-current={isActive(pathname, t.href) ? "page" : undefined}
                className={`font-display rounded-full px-5 py-2.5 text-[1.05rem] font-semibold transition-colors ${isActive(pathname, t.href) ? "bg-ink text-paper" : "text-ink hover:bg-black/5"}`}>
                {t.label}
              </Link>
            ))}
            {isAdmin && (
              <Link href="/admin" className="font-display ml-2 rounded-full px-5 py-2.5 text-[1.05rem] font-semibold text-gold-deep hover:bg-black/5">Admin</Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/search" aria-label="Search" aria-current={isActive(pathname, "/search") ? "page" : undefined} className={`grid size-12 place-items-center rounded-full ${isActive(pathname, "/search") ? "bg-ink text-paper" : "hover:bg-black/5"}`}><SearchIcon /></Link>
            <Link href="/account" aria-label="Your account" aria-current={isActive(pathname, "/account") ? "page" : undefined}
              className="hidden size-12 place-items-center rounded-full bg-card shadow-[var(--shadow-card)] md:grid"><UserIcon /></Link>
          </div>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 print:hidden border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {[...tabs, { href: "/account", label: "Profile", Icon: UserIcon }].map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8rem] font-bold">
                  <span className={`grid size-9 place-items-center rounded-xl transition-colors ${active ? "bg-ink text-paper" : "text-ink"}`}><Icon className="size-5" /></span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
