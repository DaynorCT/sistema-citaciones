import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { DocentesView } from "./docentes-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Docentes",
};

export default function DocentesPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando docentes…" />}>
      <DocentesView />
    </Suspense>
  );
}
