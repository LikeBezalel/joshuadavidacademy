import Link from "next/link";
import { Wordmark } from "@/components/ui/wordmark";

export function SiteFooter({ flush = false }: { flush?: boolean }) {
  const links = [
    ["/courses", "Courses"], ["/conference", "Conference"], ["/support", "Help & support"],
    ["/refunds", "Refund policy"], ["/terms", "Terms"], ["/privacy", "Privacy"],
  ] as const;
  return (
    <footer className={`${flush ? "" : "mt-24"} bg-panel text-on-panel`}>
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 sm:px-10 md:grid-cols-[1fr_auto]">
        <div>
          <Wordmark tone="paper" />
          <p className="mt-5 max-w-sm text-on-panel-muted">Modern study. Timeless truth.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-10 gap-y-1 sm:grid-cols-3">
            {links.map(([href, label]) => (
              <li key={href}><Link href={href} className="inline-flex min-h-11 items-center text-on-panel hover:underline">{label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mx-auto max-w-7xl px-6 pb-10 text-[0.95rem] text-on-panel-muted sm:px-10">© {new Date().getFullYear()} Joshua David Academy</p>
    </footer>
  );
}
