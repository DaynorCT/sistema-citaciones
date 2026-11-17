"use client";

import { useState } from "react";

import { FormDialog } from "@/components/form-dialog";

import { LicenseDetailBody } from "./license-detail-body";

export function LicenseDetailDialog({
  licenseId,
  canWrite,
  onClose,
  onUpdated,
}: {
  licenseId: string;
  canWrite: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <FormDialog
      open
      size="panel"
      title="Detalle de la licencia"
      description={licenseId}
      onClose={onClose}
      busy={busy}
    >
      <LicenseDetailBody
        licenseId={licenseId}
        canWrite={canWrite}
        variant="dialog"
        onAfterMutation={onUpdated}
        onBusyChange={setBusy}
        onClose={onClose}
      />
    </FormDialog>
  );
}