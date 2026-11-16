import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { DashboardView } from "./dashboard-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Resumen",
};

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando el resumen del panel…" />}>
      <DashboardView />
    </Suspense>
  );
}
