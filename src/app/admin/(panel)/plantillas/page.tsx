import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../session";
import { PlantillasView } from "./plantillas-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plantillas",
};

export default async function PlantillasPage() {
  const session = await resolveServerSession();
  const role = session?.administrator.role;
  const canWrite = role === "super_admin" || role === "admin";

  return (
    <Suspense fallback={<LoadingState label="Cargando plantillas…" />}>
      <PlantillasView canWrite={canWrite} />
    </Suspense>
  );
}
