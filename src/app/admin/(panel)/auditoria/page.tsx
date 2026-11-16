import { redirect } from "next/navigation";

import { resolveServerSession } from "../../session";
import { AuditView } from "./audit-view";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const session = await resolveServerSession();
  if (!session) redirect("/admin/login");
  if (!session.permissions.includes("audit:read")) redirect("/admin");
  return <AuditView />;
}
