import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { NuevaCitacionView } from "./nueva-citacion-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nueva citación",
};

export default function NuevaCitacionPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando…" />}>
      <NuevaCitacionView />
    </Suspense>
  );
}
