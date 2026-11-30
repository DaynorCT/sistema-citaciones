import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../session";
import { ConfiguracionView } from "./configuracion-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Configuración",
};

export default async function ConfiguracionPage() {
  const session = await resolveServerSession();
  const role = session?.administrator.role;
  const canWrite = role === "super_admin" || role === "admin";

  return (
    <Suspense fallback={<LoadingState label="Cargando configuración…" />}>
      <ConfiguracionView canWrite={canWrite} />
    </Suspense>
  );
}
