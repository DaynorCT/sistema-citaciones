"use client";

import { useCallback, useRef } from "react";

import { FormDialog } from "@/components/form-dialog";

export function GeneracionPdfPreviewDialog({
  open,
  title = "Vista previa del PDF",
  description = "Revisá el diseño de las citaciones. Usá Imprimir cuando esté listo.",
  pdfPreviewUrl,
  pdfDownloadUrl,
  onClose,
}: {
  open: boolean;
  title?: string;
  description?: string;
  pdfPreviewUrl: string;
  pdfDownloadUrl: string;
  onClose: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const imprimir = useCallback(() => {
    const frame = iframeRef.current;
    const win = frame?.contentWindow;
    if (!win) {
      window.open(pdfPreviewUrl, "_blank", "noopener,noreferrer");
      return;
    }
    win.focus();
    win.print();
  }, [pdfPreviewUrl]);

  return (
    <FormDialog
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      size="panel"
    >
      <div className="pdf-preview-shell">
        <iframe
          ref={iframeRef}
          className="pdf-preview-frame"
          title="Vista previa PDF citaciones"
          src={open ? pdfPreviewUrl : undefined}
        />
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>
          Cerrar
        </button>
        <a className="btn btn--secondary" href={pdfDownloadUrl}>
          Descargar PDF
        </a>
        <button type="button" className="btn btn--primary" onClick={imprimir}>
          Imprimir
        </button>
      </div>
    </FormDialog>
  );
}
