import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Joshua David Academy" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin("/admin");
  const { count } = await adminClient().from("questions").select("id", { count: "exact", head: true }).eq("status", "open");
  return (
    <div className="min-h-dvh bg-paper lg:flex">
      <AdminNav openQuestions={count ?? 0} />
      <main id="main" className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-12 lg:py-10">{children}</main>
    </div>
  );
}
