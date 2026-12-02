import type { ReactNode } from "react";

import { pdfCamposDesdePlantilla } from "@/citaciones/plantilla-pdf-meta";
import { FormDialog } from "@/components/form-dialog";
import { ErrorState, LoadingState } from "@/components/states";
import { useAdminQuery } from "@/components/use-admin-query";
import type { PlantillaDetalle } from "@/lib/citaciones-api";

function Texto({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="dialog-detail-row">
      <dt className="dialog-detail-label">{label}</dt>
      <dd className="dialog-detail-value">{children}</dd>
    </div>
  );
}

export function PlantillaTextosDialog({
  plantillaId,
  nombre,
  load,
  onClose,
}: {
  plantillaId: string;
  nombre: string;
  load: (id: string) => Promise<PlantillaDetalle>;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useAdminQuery(
    () => load(plantillaId),
    [plantillaId],
  );
  const pdf = data ? pdfCamposDesdePlantilla(data.version.proyectoGrapes) : null;

  return (
    // Refresh FormDialog's focus trap when the retry button appears or disappears.
    <FormDialog
      key={error ? "error" : "detail"}
      open
      title={`Textos de ${nombre}`}
      description="Textos guardados en la versión actual de la plantilla."
      onClose={onClose}
    >
      {loading ? <LoadingState label="Cargando textos…" /> : null}
      {error ? (
        <ErrorState
          message={error}
          action={
            <button type="button" className="btn btn--secondary" onClick={reload}>
              Reintentar
            </button>
          }
        />
      ) : null}
      {!loading && !error && data && pdf ? (
        <dl className="dialog-detail plantilla-textos">
          <Texto label="Título:">
            {pdf.citacion_titulo ?? data.citacionTitulo}
            <span className="table-muted"> + materia (Excel)</span>
          </Texto>
          <Texto label="Etiquetas:">
            <strong>{pdf.etiqueta_nombre ?? data.pdfEtiquetaNombre}</strong> nombre ·{" "}
            <strong>{pdf.etiqueta_curso ?? data.pdfEtiquetaCurso}</strong> curso{" "}
            <span className="table-muted">(Excel)</span>
          </Texto>
          <Texto label="Invitación:">
            <p>{pdf.texto_invitacion ?? "—"}</p>
            <p className="table-muted">U.E. (Config.) · fecha/hora (citación)</p>
          </Texto>
          {pdf.texto_fin_con_temas ? (
            <Texto label="Si hay temas marcados, termina con">
              {pdf.texto_fin_con_temas}
            </Texto>
          ) : null}
          {pdf.texto_fin_sin_temas ? (
            <Texto label="Si no hay temas, termina con">
              {pdf.texto_fin_sin_temas}
            </Texto>
          ) : null}
          <Texto label="Temas (marca × en citación):">
            {pdf.simbolo_tema ?? data.pdfSimboloTema}{" "}
            {pdf.etiqueta_tema_rendimiento ?? data.pdfEtiquetaTemaRendimiento} /{" "}
            {pdf.etiqueta_tema_comportamiento ?? data.pdfEtiquetaTemaComportamiento} /{" "}
            {pdf.etiqueta_tema_otros ?? data.pdfEtiquetaTemaOtros}
          </Texto>
          <Texto label="Cierre:">{pdf.texto_cierre ?? data.pdfTextoCierre}</Texto>
        </dl>
      ) : null}
    </FormDialog>
  );
}
