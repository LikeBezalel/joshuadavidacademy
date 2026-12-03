import type { Metadata } from "next";
import { AddAdminForm, RemoveAdminButton } from "@/components/admin/people";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Administrators" };

export default async function Administrators() {
  const me = await requireAdmin();
  const { data: admins } = await adminClient().from("profiles").select("id, email, full_name").eq("role", "admin").order("email");
  return (
    <>
      <AdminHeader title="Administrators">Administrators can change courses, give and remove access, answer questions and change settings. There must always be at least one.</AdminHeader>
      <div className="grid max-w-3xl gap-6">
        <Panel>
          <ul className="divide-y divide-line">
            {(admins ?? []).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1"><span className="font-bold">{a.full_name || a.email}</span>{a.full_name && <span className="block text-[0.9rem] text-muted">{a.email}</span>}</span>
                {a.id === me.id && <span className="text-[0.9rem] text-muted">You</span>}
                {(admins?.length ?? 0) > 1 && <RemoveAdminButton userId={a.id} label={a.full_name || a.email} self={a.id === me.id} />}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Add an administrator" id="aa-h">
          <p className="mb-4 text-[0.95rem] text-muted">They need to have signed in to the academy once with this email.</p>
          <AddAdminForm />
        </Panel>
      </div>
    </>
  );
}
