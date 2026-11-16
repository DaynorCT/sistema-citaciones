import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { resolveServerSession } from "../../../session";
import { LicenciaDetalleView } from "./licencia-detalle-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Detalle de licencia",
};

/**
 * Detail of a single license.
 *
 * The identifier comes from the URL and the state of the license is always
 * read from the API, never from a previous screen.
 */
export default async function LicenciaDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await resolveServerSession();
  const canWrite = session?.permissions.includes("licenses:write") ?? false;

  return (
    <Suspense fallback={<LoadingState label="Cargando la licencia…" />}>
      <LicenciaDetalleView id={id} canWrite={canWrite} />
    </Suspense>
  );
}
