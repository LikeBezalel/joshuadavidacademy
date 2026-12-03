"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Wordmark } from "@/components/ui/wordmark";

const items = [
  ["/admin", "Dashboard"],
  ["/admin/courses", "Courses"],
  ["/admin/questions", "Q&A inbox"],
  ["/admin/students", "Students"],
  ["/admin/orders", "Orders"],
  ["/admin/certificates", "Certificates"],
  ["/admin/analytics", "Analytics"],
  ["/admin/announcements", "Announcements"],
  ["/admin/emails", "Email log"],
  ["/admin/administrators", "Administrators"],
  ["/admin/settings", "Settings"],
  ["/admin/audit", "Audit log"],
] as const;

export function AdminNav({ openQuestions }: { openQuestions: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));
  const list = (
    <ul className="space-y-1">
      {items.map(([href, label]) => (
        <li key={href}>
          <Link href={href} onClick={() => setOpen(false)} aria-current={active(href) ? "page" : undefined}
            className={`flex min-h-11 items-center justify-between rounded-2xl px-4 font-bold transition-colors ${active(href) ? "bg-ink text-paper" : "hover:bg-black/5"}`}>
            {label}
            {href === "/admin/questions" && openQuestions > 0 && (
              <span className={`tabular rounded-full px-2 text-[0.85rem] ${active(href) ? "bg-paper text-ink" : "bg-gold text-ink"}`}>{openQuestions}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <div className="flex items-center justify-between gap-4 px-5 py-4 lg:hidden">
        <Wordmark href="/admin" />
        <button type="button" aria-expanded={open} aria-controls="admin-menu" onClick={() => setOpen((o) => !o)} className="min-h-11 rounded-full bg-ink px-5 font-bold text-paper">
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open && <nav id="admin-menu" aria-label="Admin" className="border-b border-line px-4 pb-4 lg:hidden">{list}</nav>}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 overflow-y-auto border-r border-line px-4 py-6 lg:flex">
        <div className="px-2"><Wordmark href="/admin" /><p className="eyebrow mt-3 text-gold-deep">Admin</p></div>
        <nav aria-label="Admin">{list}</nav>
        <Link href="/home" className="mt-auto rounded-2xl px-4 py-3 font-bold text-muted hover:bg-black/5">← Student view</Link>
      </aside>
    </>
  );
}
