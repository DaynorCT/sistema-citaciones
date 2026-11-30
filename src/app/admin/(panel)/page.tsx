import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states";

import { CitacionesDashboardView } from "./citaciones-dashboard-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando el panel…" />}>
      <CitacionesDashboardView />
    </Suspense>
  );
}
