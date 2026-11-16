import { redirect } from "next/navigation";

import { DevicesView } from "./devices-view";
import { resolveServerSession } from "../../session";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const session = await resolveServerSession();
  if (!session) redirect("/admin/login");
  const canWrite = session.permissions.includes("activations:write");
  return <DevicesView canWrite={canWrite} />;
}
