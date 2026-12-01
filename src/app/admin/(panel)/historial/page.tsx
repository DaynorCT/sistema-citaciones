import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { HistorialView } from "./historial-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Historial",
};

export default function HistorialPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando historial…" />}>
      <HistorialView />
    </Suspense>
  );
}
