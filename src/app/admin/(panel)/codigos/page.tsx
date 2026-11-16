import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../session";
import { CodesView } from "./codes-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Códigos",
};

/**
 * Activation-codes section of the panel.
 *
 * The server resolves the session to decide which mutations to expose. The
 * API remains the authority and independently checks every permission and
 * state transition.
 */
export default async function CodesPage() {
  const session = await resolveServerSession();
  const canWrite = session?.permissions.includes("codes:write") ?? false;

  return (
    <Suspense fallback={<LoadingState label="Cargando códigos…" />}>
      <CodesView canWrite={canWrite} />
    </Suspense>
  );
}
