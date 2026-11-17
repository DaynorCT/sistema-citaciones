"use client";

import { LicenseDetailBody } from "../license-detail-body";

/**
 * Detail of a single license (full page).
 */
export function LicenciaDetalleView({
  id,
  canWrite,
}: {
  id: string;
  canWrite: boolean;
}) {
  return <LicenseDetailBody licenseId={id} canWrite={canWrite} variant="page" />;
}