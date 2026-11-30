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
  type Plantilla,
} from "@/lib/citaciones-api";
import { DEFAULT_PAGE_LIMIT, describeError, formatDateTime } from "@/lib/admin-ui";

import { PlantillaCreateDialog } from "./plantilla-create-dialog";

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
      await api.createPlantilla({
        nombre: String(body.get("nombre") ?? "").trim(),
        descripcion:
          String(body.get("descripcion") ?? "").trim() || undefined,
      });
      form.reset();
      setCreating(false);
      reload();
      return "Plantilla creada correctamente.";
    });
  }

  async function toggleActiva(row: Plantilla) {
    await action.run(async () => {
      await api.updatePlantilla(row.id, { activa: !row.activa });
      reload();
      return row.activa ? "Plantilla desactivada." : "Plantilla activada.";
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
                  key: "version",
                  header: "Versión",
                  render: (row) => row.versionActual,
                },
                {
                  key: "pagina",
                  header: "Página",
                  render: (row) => (
                    <>
                      {row.tamanoPagina} · {row.orientacion} ·{" "}
                      {row.citacionesPorPagina}/pág.
                    </>
                  ),
                },
                {
                  key: "actualizado",
                  header: "Actualización",
                  render: (row) => formatDateTime(row.actualizadoEn),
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
    </>
  );
}
