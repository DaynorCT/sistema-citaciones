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
      size="wide"
      title={nombre}
      description="Textos de la plantilla · Solo lectura"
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
        <div className="plantilla-textos">
          <section className="plantilla-textos-section">
            <h3>Datos del PDF</h3>
            <dl className="plantilla-textos-list">
              <Texto label="Título base">
                <strong>{pdf.citacion_titulo ?? data.citacionTitulo}</strong>
                <span className="table-muted"> + materia (Excel)</span>
              </Texto>
            </dl>
            <dl className="dialog-form-grid plantilla-textos-etiquetas">
              <Texto label="Etiqueta del nombre">
                {pdf.etiqueta_nombre ?? data.pdfEtiquetaNombre}
              </Texto>
              <Texto label="Etiqueta del curso">
                {pdf.etiqueta_curso ?? data.pdfEtiquetaCurso}
              </Texto>
            </dl>
          </section>
          <section className="plantilla-textos-section">
            <h3>Invitación</h3>
            <p className="plantilla-textos-invitacion">{pdf.texto_invitacion ?? "—"}</p>
            <p>U.E. (Config.) · fecha/hora (citación)</p>
            {pdf.texto_fin_con_temas || pdf.texto_fin_sin_temas ? (
              <dl className="dialog-form-grid plantilla-textos-finales">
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
              </dl>
            ) : null}
          </section>
          <section className="plantilla-textos-section">
            <h3>Temas y cierre</h3>
            <dl className="plantilla-textos-list">
              <Texto label="Temas">
                <ul className="plantilla-textos-temas" role="list">
                  <li>{pdf.etiqueta_tema_rendimiento ?? data.pdfEtiquetaTemaRendimiento}</li>
                  <li>{pdf.etiqueta_tema_comportamiento ?? data.pdfEtiquetaTemaComportamiento}</li>
                  <li>{pdf.etiqueta_tema_otros ?? data.pdfEtiquetaTemaOtros}</li>
                </ul>
              </Texto>
              <Texto label="Símbolo si se marca en citación">
                {pdf.simbolo_tema ?? data.pdfSimboloTema}
              </Texto>
              <Texto label="Cierre / firma">{pdf.texto_cierre ?? data.pdfTextoCierre}</Texto>
            </dl>
          </section>
        </div>
      ) : null}
    </FormDialog>
  );
}
