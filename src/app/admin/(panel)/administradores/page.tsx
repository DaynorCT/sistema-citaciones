import { redirect } from "next/navigation";

import { resolveServerSession } from "../../session";
import { AdministratorsView } from "./admins-view";

export const dynamic = "force-dynamic";

export default async function AdministratorsPage() {
  const session = await resolveServerSession();
  if (!session) redirect("/admin/login");
  if (session.administrator.role !== "super_admin") redirect("/admin");
  return <AdministratorsView currentId={session.administrator.id} />;
}
