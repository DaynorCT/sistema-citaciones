"use client";

import { useMemo, useState } from "react";

import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { readOffset, useListParams } from "@/components/use-list-params";
import {
  createCitacionesApiClient,
  type ActualizarPlantillaInput,
  type Plantilla,
} from "@/lib/citaciones-api";
import { DEFAULT_PAGE_LIMIT, describeError, formatDateTime } from "@/lib/admin-ui";

import { PlantillaCreateDialog } from "./plantilla-create-dialog";
import { PlantillaEditDialog } from "./plantilla-edit-dialog";

function etiquetaMotorPdf(motor: string) {
  if (motor === "aula_abierta") return "Aula abierta";
  return motor || "—";
}

function describeActiva(activa: boolean) {
  return activa
    ? { label: "ACTIVA", tone: "success" as const, hint: "Disponible para generar." }
    : {
        label: "INACTIVA",
        tone: "neutral" as const,
        hint: "No aparece en nuevas generaciones.",
      };
}

export function PlantillasView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { params, setParams } = useListParams();
  const offset = readOffset(params);

  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const action = useAdminAction();

  const { data, error, loading, reload } = useAdminQuery(
    () =>
      api.listPlantillas({
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      }),
    [offset],
  );

  async function createPlantilla(form: HTMLFormElement) {
    const body = new FormData(form);
    await action.run(async () => {
      const created = await api.createPlantilla({
        nombre: String(body.get("nombre") ?? "").trim(),
        descripcion:
          String(body.get("descripcion") ?? "").trim() || undefined,
        motorPdf: "aula_abierta",
        contenidoInicial: {
          pdf: {
            citacion_titulo: String(body.get("citacion_titulo") ?? "").trim(),
            etiqueta_nombre: String(body.get("etiqueta_nombre") ?? "").trim(),
            etiqueta_curso: String(body.get("etiqueta_curso") ?? "").trim(),
            texto_invitacion: String(body.get("texto_invitacion") ?? "").trim(),
            texto_fin_con_temas: String(
              body.get("texto_fin_con_temas") ?? "",
            ).trim(),
            texto_fin_sin_temas: String(
              body.get("texto_fin_sin_temas") ?? "",
            ).trim(),
            simbolo_tema: String(body.get("simbolo_tema") ?? "").trim(),
            etiqueta_tema_rendimiento: String(
              body.get("etiqueta_tema_rendimiento") ?? "",
            ).trim(),
            etiqueta_tema_comportamiento: String(
              body.get("etiqueta_tema_comportamiento") ?? "",
            ).trim(),
            etiqueta_tema_otros: String(body.get("etiqueta_tema_otros") ?? "").trim(),
            texto_cierre: String(body.get("texto_cierre") ?? "").trim(),
          },
        },
      });
      form.reset();
      setCreating(false);
      setEditingId(created.id);
      reload();
      return "Plantilla creada. Revisá variables y datos en el editor.";
    });
  }

  async function toggleActiva(row: Plantilla) {
    await action.run(async () => {
      await api.updatePlantilla(row.id, { activa: !row.activa });
      reload();
      return row.activa ? "Plantilla desactivada." : "Plantilla activada.";
    });
  }

  async function savePlantilla(id: string, input: ActualizarPlantillaInput) {
    await action.run(async () => {
      await api.updatePlantilla(id, input);
      setEditingId(null);
      reload();
      return "Plantilla actualizada.";
    });
  }

  async function duplicate(row: Plantilla) {
    await action.run(async () => {
      await api.duplicatePlantilla(row.id);
      reload();
      return "Plantilla duplicada.";
    });
  }

  async function remove(row: Plantilla) {
    const extra = row.tieneGeneraciones
      ? "Se ocultará del listado porque tiene generaciones en el historial."
      : "Se eliminará definitivamente.";
    if (!window.confirm(`¿Eliminar «${row.nombre}»? ${extra}`)) return;
    await action.run(async () => {
      await api.deletePlantilla(row.id);
      reload();
      return "Plantilla eliminada.";
    });
  }

  const items = data?.items ?? [];
  const page = data?.page;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Plantillas</h1>
          <p className="page-lead">
            Formatos de citación con versionado independiente para el historial.
          </p>
        </div>
        {canWrite ? (
          <div className="page-head-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setCreating(true)}
              disabled={action.pending}
            >
              Nueva plantilla
            </button>
          </div>
        ) : null}
      </div>

      {action.notice ? (
        <InlineNotice tone={action.notice.tone} message={action.notice.message} />
      ) : null}

      <section className="card" aria-labelledby="titulo-plantillas">
        <div className="card-head">
          <h2 id="titulo-plantillas">Listado</h2>
        </div>

        {loading && !data ? <LoadingState label="Cargando plantillas…" /> : null}
        {error ? (
          <ErrorState
            message={describeError(error)}
            action={
              <button type="button" className="btn btn--secondary" onClick={reload}>
                Reintentar
              </button>
            }
          />
        ) : null}

        {!loading && !error ? (
          <>
            <DataTable
              caption="Plantillas registradas"
              rows={items}
              rowKey={(row) => row.id}
              empty={
                <p className="cell-muted">
                  Todavía no hay plantillas. Creá la primera con el botón de arriba.
                </p>
              }
              columns={[
                {
                  key: "nombre",
                  header: "Nombre",
                  render: (row) => (
                    <>
                      <p className="table-primary">{row.nombre}</p>
                      {row.descripcion ? (
                        <p className="table-muted">{row.descripcion}</p>
                      ) : null}
                    </>
                  ),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (row) => {
                    const estado = describeActiva(row.activa);
                    return <StatusPill status={estado} />;
                  },
                },
                {
                  key: "textosPlantilla",
                  header: "Textos guardados en plantilla",
                  render: (row) => (
                    <ul className="plantilla-tabla-textos">
                      <li>
                        <strong>Título:</strong> {row.citacionTitulo}
                        <span className="table-muted"> + materia (Excel)</span>
                      </li>
                      <li>
                        <strong>{row.pdfEtiquetaNombre}</strong> nombre ·{" "}
                        <strong>{row.pdfEtiquetaCurso}</strong> curso{" "}
                        <span className="table-muted">(Excel)</span>
                      </li>
                      <li>
                        <strong>Invitación:</strong>{" "}
                        {row.pdfInvitacionResumen || "—"}
                        <span className="table-muted">
                          {" "}
                          · U.E. (Config.) · fecha/hora (citación)
                        </span>
                      </li>
                      <li>
                        <strong>Temas (marca × en citación):</strong>{" "}
                        {row.pdfSimboloTema}{" "}
                        {row.pdfEtiquetaTemaRendimiento} /{" "}
                        {row.pdfEtiquetaTemaComportamiento} /{" "}
                        {row.pdfEtiquetaTemaOtros}
                      </li>
                      <li>
                        <strong>Cierre:</strong> {row.pdfTextoCierre}
                      </li>
                    </ul>
                  ),
                },
                {
                  key: "meta",
                  header: "Formato",
                  render: (row) => (
                    <>
                      <p className="table-primary">{etiquetaMotorPdf(row.motorPdf)}</p>
                      <p className="table-muted">
                        v{row.versionActual} · {row.cantidadVariables} campos ·{" "}
                        {row.tamanoPagina} {row.orientacion}
                      </p>
                    </>
                  ),
                },
                {
                  key: "actualizado",
                  header: "Actualización",
                  render: (row) => formatDateTime(row.actualizadoEn),
                },
                {
                  key: "revisar",
                  header: "Revisar",
                  render: (row: Plantilla) => (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setEditingId(row.id)}
                      disabled={action.pending}
                    >
                      {canWrite ? "Ver / editar" : "Ver"}
                    </button>
                  ),
                },
                ...(canWrite
                  ? [
                      {
                        key: "acciones",
                        header: "Acciones",
                        render: (row: Plantilla) => (
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => toggleActiva(row)}
                              disabled={action.pending}
                            >
                              {row.activa ? "Desactivar" : "Activar"}
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => duplicate(row)}
                              disabled={action.pending}
                            >
                              Duplicar
                            </button>
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              onClick={() => remove(row)}
                              disabled={action.pending}
                            >
                              Eliminar
                            </button>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {page ? (
              <Pagination
                state={{
                  limit: page.limit,
                  offset: page.offset,
                  hasMore: page.hasMore,
                  count: page.count,
                }}
                busy={action.pending}
                onChange={(nextOffset) => setParams({ offset: nextOffset })}
              />
            ) : null}
          </>
        ) : null}
      </section>

      <PlantillaCreateDialog
        open={creating}
        pending={action.pending}
        onClose={() => setCreating(false)}
        onSubmit={createPlantilla}
      />

      <PlantillaEditDialog
        plantillaId={editingId}
        open={editingId !== null}
        canWrite={canWrite}
        pending={action.pending}
        onClose={() => setEditingId(null)}
        onSubmit={savePlantilla}
      />
    </>
  );
}
