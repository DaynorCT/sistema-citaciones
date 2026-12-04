"use client";

import { useEffect, useMemo, useState } from "react";

import { formatearMaterias } from "@/citaciones/generacion-context";
import { pdfCamposDesdePlantilla } from "@/citaciones/plantilla-pdf-meta";

import { DataTable } from "@/components/data-table";
import { ExcelIcon } from "@/components/icons";
import { GeneracionPdfPreviewDialog } from "@/components/generacion-pdf-preview-dialog";
import { ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import {
  createCitacionesApiClient,
  type CrearGeneracionInput,
  type Plantilla,
} from "@/lib/citaciones-api";
import { describeError } from "@/lib/admin-ui";
import { fechaCalendarioBolivia, horaActualBolivia } from "@/lib/bolivia-fecha";

export function NuevaCitacionView() {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const action = useAdminAction();

  const { data, error, loading } = useAdminQuery(
    () => api.listPlantillas({ estado: "ACTIVO", limit: 50, offset: 0 }),
    [],
  );

  const plantillas = data?.items ?? [];
  const [plantillaId, setPlantillaId] = useState("");
  const [nombre, setNombre] = useState("");
  const [fechaEmision, setFechaEmision] = useState(() => fechaCalendarioBolivia());
  const [fechaReunion, setFechaReunion] = useState("");
  const [horaReunion, setHoraReunion] = useState(() => horaActualBolivia());
  const [lugarReunion, setLugarReunion] = useState("");
  const [temaRendimiento, setTemaRendimiento] = useState(true);
  const [temaComportamiento, setTemaComportamiento] = useState(false);
  const [temaOtros, setTemaOtros] = useState(false);
  const [textoOtros, setTextoOtros] = useState("");
  const [filas, setFilas] = useState<CrearGeneracionInput["destinatarios"]>([]);
  const [advertencias, setAdvertencias] = useState<string[]>([]);
  const [generacionId, setGeneracionId] = useState<string | null>(null);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const plantillaSeleccionada = plantillas.find((p) => p.id === plantillaId);

  const [etiquetasTemas, setEtiquetasTemas] = useState({
    rendimiento: "RENDIMIENTO",
    comportamiento: "COMPORTAMIENTO",
    otros: "OTROS",
  });

  useEffect(() => {
    if (!plantillaId) {
      setEtiquetasTemas({
        rendimiento: "RENDIMIENTO",
        comportamiento: "COMPORTAMIENTO",
        otros: "OTROS",
      });
      return;
    }
    let cancelado = false;
    void api.getPlantilla(plantillaId).then((detalle) => {
      if (cancelado) return;
      const pdf = pdfCamposDesdePlantilla(detalle.version.proyectoGrapes);
      setEtiquetasTemas({
        rendimiento: String(pdf.etiqueta_tema_rendimiento ?? "RENDIMIENTO"),
        comportamiento: String(
          pdf.etiqueta_tema_comportamiento ?? "COMPORTAMIENTO",
        ),
        otros: String(pdf.etiqueta_tema_otros ?? "OTROS"),
      });
    });
    return () => {
      cancelado = true;
    };
  }, [api, plantillaId]);

  async function onExcelChange(file: File | null) {
    if (!file) return;
    setFilas([]);
    setAdvertencias([]);
    setFormError(null);
    setGeneracionId(null);
    await action.run(async () => {
      const resultado = await api.parseExcelEstudiantes(file);
      setFilas(resultado.filas);
      setAdvertencias(resultado.advertencias);
      if (!nombre.trim() && file.name) {
        setNombre(file.name.replace(/\.[^.]+$/, ""));
      }
      return resultado.filas.length > 0
        ? `Se importaron ${resultado.filas.length} estudiantes.`
        : "No se importaron filas válidas.";
    });
  }

  async function generar(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!plantillaId) {
      setFormError("Seleccione una plantilla activa.");
      return;
    }
    if (filas.length === 0) {
      setFormError("Importe un Excel con al menos un estudiante.");
      return;
    }

    await action.run(async () => {
      const item = await api.createGeneracion({
        nombre: nombre.trim() || `Citación ${fechaReunion || fechaCalendarioBolivia()}`,
        plantillaId,
        datosGenerales: {
          fechaEmision,
          fechaReunion,
          horaReunion,
          lugarReunion: lugarReunion.trim() || undefined,
          temaRendimiento,
          temaComportamiento,
          temaOtros,
          textoOtros: temaOtros ? textoOtros.trim() : undefined,
        },
        destinatarios: filas,
      });
      setGeneracionId(item.id);
      setPdfPreviewOpen(true);
      return `Generación creada (${item.cantidadEstudiantes} citaciones).`;
    });
  }

  if (loading) return <LoadingState label="Cargando plantillas…" />;
  if (error) return <ErrorState message={describeError(error)} />;

  return (
    <>
      <div className="page-head page-head--nueva-citacion">
        <div>
          <h1>Citación</h1>
        </div>
      </div>

      {formError ? (
        <InlineNotice tone="error" message={formError} />
      ) : null}
      {action.notice ? (
        <InlineNotice tone={action.notice.tone} message={action.notice.message} />
      ) : null}

      <form className="card form-stack" onSubmit={generar}>
        <div className="citacion-form-grid">
          <label className="field">
            <span className="field-label">Nombre de la generación</span>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Aula abierta noviembre"
            />
          </label>

          <label className="field">
            <span className="field-label">Plantilla</span>
            <select
              required
              value={plantillaId}
              onChange={(e) => setPlantillaId(e.target.value)}
            >
              <option value="">Seleccionar…</option>
              {plantillas.map((p: Plantilla) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">Fecha de emisión</span>
            <input
              type="date"
              required
              value={fechaEmision}
              onChange={(e) => setFechaEmision(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Fecha de reunión</span>
            <input
              type="date"
              required
              value={fechaReunion}
              onChange={(e) => setFechaReunion(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Hora (24 h, Bolivia)</span>
            <input
              type="time"
              required
              value={horaReunion}
              onChange={(e) => setHoraReunion(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Lugar (opcional)</span>
            <input
              type="text"
              value={lugarReunion}
              onChange={(e) => setLugarReunion(e.target.value)}
            />
          </label>
        </div>

        {plantillaSeleccionada ? (
          <p className="cell-muted">
            Versión {plantillaSeleccionada.versionActual} ·{" "}
            {plantillaSeleccionada.tamanoPagina}{" "}
            {plantillaSeleccionada.orientacion}
          </p>
        ) : plantillas.length === 0 ? (
          <p className="cell-muted">
            No hay plantillas activas. Ejecute la app en desarrollo para el seed
            o active una plantilla en el menú Plantillas.
          </p>
        ) : null}

        <fieldset className="field citacion-topics">
          <legend className="field-label">Temas a tratar</legend>
          <p className="cell-muted citacion-topics__hint">
            Los temas se imprimen en el PDF solo si los marcás.
          </p>
          <div className="citacion-topics__options">
            <label className="check-row">
              <input
                type="checkbox"
                checked={temaRendimiento}
                onChange={(e) => setTemaRendimiento(e.target.checked)}
              />
              {etiquetasTemas.rendimiento}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={temaComportamiento}
                onChange={(e) => setTemaComportamiento(e.target.checked)}
            />
            {etiquetasTemas.comportamiento}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={temaOtros}
                onChange={(e) => setTemaOtros(e.target.checked)}
            />
            {etiquetasTemas.otros}
            </label>
          </div>
          {temaOtros ? (
            <input
              type="text"
              className="citacion-topics__other"
              placeholder="Detalle del tema «Otros»"
              value={textoOtros}
              onChange={(e) => setTextoOtros(e.target.value)}
            />
          ) : null}
        </fieldset>

        <section className="citacion-excel" aria-labelledby="citacion-excel-title">
          <div className="citacion-excel__copy">
            <span className="citacion-excel__icon" aria-hidden="true">
              <ExcelIcon />
            </span>
            <div>
              <h2 id="citacion-excel-title">Importar estudiantes</h2>
              <p>
                Subí un .xlsx con las columnas RUDE (como texto), Estudiante, Curso y Materia.
                Dejá Materia en blanco para quienes no querés citar. Varias materias del mismo RUDE generan una sola citación.
              </p>
            </div>
          </div>
          <label className="btn btn--secondary citacion-excel__button">
            Examinar archivo
            <input
              className="citacion-excel__input"
              type="file"
              accept=".xlsx"
              disabled={action.pending}
              onChange={(e) => onExcelChange(e.target.files?.[0] ?? null)}
            />
          </label>
        </section>

        {advertencias.length > 0 ? (
          <p className="cell-muted" role="status">
            {advertencias.join(" ")}
          </p>
        ) : null}

        {filas.length > 0 ? (
          <section aria-label="Vista previa importación">
            <h2 className="section-title">Estudiantes importados ({filas.length})</h2>
            <DataTable
              caption="Estudiantes importados"
              columns={[
                {
                  key: "nombre",
                  header: "Nombre",
                  render: (row) => row.nombre,
                },
                {
                  key: "referencia",
                  header: "Referencia",
                  render: (row) => row.referencia,
                },
                {
                  key: "materia",
                  header: "Materias",
                  render: (row) => formatearMaterias(row) || "—",
                },
              ]}
              rows={filas.map((fila, index) => ({ ...fila, claveVistaPrevia: String(index) }))}
              rowKey={(row) => row.claveVistaPrevia}
            />
          </section>
        ) : null}

        <div className="form-actions citacion-form-actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={action.pending || filas.length === 0}
          >
            Generar citaciones
          </button>
          {generacionId ? (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setPdfPreviewOpen(true)}
            >
              Vista previa PDF
            </button>
          ) : null}
        </div>
      </form>

      {generacionId ? (
        <GeneracionPdfPreviewDialog
          open={pdfPreviewOpen}
          title="Citaciones generadas"
          pdfPreviewUrl={api.pdfGeneracionUrl(generacionId, true)}
          pdfDownloadUrl={api.pdfGeneracionUrl(generacionId)}
          onClose={() => setPdfPreviewOpen(false)}
        />
      ) : null}
    </>
  );
}
