import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../session";
import { LicenciasView } from "./licencias-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Licencias",
};

/**
 * Licenses section of the panel.
 *
 * The session is resolved on the server so the screen knows whether the
 * administrator may mutate licenses. The API remains the authority: it
 * rejects every request that the role does not allow.
 */
export default async function LicenciasPage() {
  const session = await resolveServerSession();
  const canWrite = session?.permissions.includes("licenses:write") ?? false;

  return (
    <Suspense fallback={<LoadingState label="Cargando licencias…" />}>
      <LicenciasView canWrite={canWrite} />
    </Suspense>
  );
}
