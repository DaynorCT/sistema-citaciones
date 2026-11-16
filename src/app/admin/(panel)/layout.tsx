import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AdminShell } from "@/components/admin-shell";

import { resolveServerSession } from "../session";

export const dynamic = "force-dynamic";

/**
 * Protected shell of the panel.
 *
 * The session is resolved on the server against the local session service,
 * with the cookie of the request. An anonymous or expired session never
 * reaches a panel screen: the visitor is sent to the login screen.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const session = await resolveServerSession();
  if (!session) redirect("/admin/login");

  return (
    <AdminShell administrator={session.administrator}>{children}</AdminShell>
  );
}
