import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../session";
import { HistorialView } from "./historial-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Historial",
};

export default async function HistorialPage() {
  const session = await resolveServerSession();
  const role = session?.administrator.role;
  const canWrite = role === "super_admin" || role === "admin";

  return (
    <Suspense fallback={<LoadingState label="Cargando historial…" />}>
      <HistorialView canWrite={canWrite} />
    </Suspense>
  );
}
