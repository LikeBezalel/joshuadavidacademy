import { AppNav } from "@/components/shell/app-nav";
import { isAdmin, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = await isAdmin(user.id);
  return (
    <div className="min-h-dvh overflow-x-clip pb-24 md:pb-0">
      <AppNav isAdmin={admin} />
      <main id="main">{children}</main>
    </div>
  );
}
