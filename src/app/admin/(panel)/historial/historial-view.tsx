"use client";

import { useMemo, useState } from "react";

import { DataTable } from "@/components/data-table";
import { GeneracionPdfPreviewDialog } from "@/components/generacion-pdf-preview-dialog";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, LoadingState } from "@/components/states";
import { IconActionButton } from "@/components/icon-action-button";
import { StatusSwitch } from "@/components/status-switch";
import { Tooltip } from "@/components/tooltip";
import { DownloadIcon, EditIcon, ViewIcon } from "@/components/icons";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { readOffset, useListParams } from "@/components/use-list-params";
import {
  createCitacionesApiClient,
  type Generacion,
} from "@/lib/citaciones-api";
import { DEFAULT_PAGE_LIMIT, describeError } from "@/lib/admin-ui";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";

import { GeneracionEditDialog } from "./generacion-edit-dialog";

export function HistorialView() {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { params, setParams } = useListParams();
  const offset = readOffset(params);

  const { data, error, loading, reload } = useAdminQuery(
    () => api.listGeneraciones({ limit: DEFAULT_PAGE_LIMIT, offset }),
    [offset],
  );

  const items = data?.items ?? [];
  const page = data?.page;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<Generacion | null>(null);
  const [statusConfirmation, setStatusConfirmation] = useState<{
    item: Generacion;
    request: ConfirmRequest;
  } | null>(null);
  const action = useAdminAction();

  function requestGenerationStatusChange(item: Generacion) {
    const desactivando = item.estado === "ACTIVO";
    setStatusConfirmation({
      item,
      request: {
        title: desactivando ? "Desactivar generación" : "Activar generación",
        description: desactivando
          ? "Al desactivar esta generación, dejará de aparecer en Historial y ya no se podrá ver ni descargar su documento. ¿Querés continuar?"
          : "Al activar esta generación, volverá a aparecer en Historial y se podrá ver y descargar su documento. ¿Querés continuar?",
        confirmLabel: desactivando ? "Desactivar" : "Activar",
        tone: desactivando ? "danger" : "primary",
      },
    });
  }

  async function confirmGenerationStatusChange() {
    if (!statusConfirmation) return;
    const { item } = statusConfirmation;
    await action.run(async () => {
      await api.updateGeneracionStatus(
        item.id,
        item.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO",
      );
      setStatusConfirmation(null);
      reload();
      return item.estado === "ACTIVO"
        ? "Generación desactivada."
        : "Generación activada.";
    });
  }

  async function saveGenerationDetails(
    item: Generacion,
    datos: Partial<NonNullable<Generacion["datosGenerales"]>>,
  ) {
    await action.run(async () => {
      await api.updateGeneracionDetails(item.id, datos);
      setEditingItem(null);
      reload();
      return "Se actualizaron los datos y el PDF de la citación.";
    });
  }

  return (
    <>
      <div className="page-head page-head--historial">
        <div>
          <h1>Historial</h1>
        </div>
      </div>

      <section className="card">
        {loading && !data ? (
          <LoadingState label="Cargando historial…" />
        ) : null}
        {error ? (
          <ErrorState
            message={describeError(error)}
            action={
              <button
                type="button"
                className="btn btn--secondary"
                onClick={reload}
              >
                Reintentar
              </button>
            }
          />
        ) : null}

        {data ? (
          <>
            <DataTable<Generacion>
              caption=""
              columns={[
                {
                  key: "nombre",
                  header: "Nombre",
                  render: (row) => row.nombre,
                },
                {
                  key: "plantilla",
                  header: "Plantilla",
                  render: (row) => row.plantilla.nombre,
                },
                {
                  key: "version",
                  header: "Versión",
                  render: (row) => String(row.plantillaVersion.numeroVersion),
                },
                {
                  key: "cantidad",
                  header: "Estudiantes",
                  render: (row) => String(row.cantidadEstudiantes),
                },
                {
                  key: "fecha",
                  header: "Creado",
                  render: (row) => new Date(row.creadoEn).toLocaleDateString("es-BO"),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (row) => (
                    <StatusPill
                      status={
                        row.estado === "ACTIVO"
                          ? { label: "ACTIVO", tone: "success", hint: "Generación activa." }
                          : { label: "INACTIVO", tone: "danger", hint: "Generación inactiva." }
                      }
                    />
                  ),
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (row) => (
                    <span className="table-actions">
                      <Tooltip content={row.estado === "ACTIVO" ? "Desactivar generación" : "Activar generación"}>
                        <span>
                          <StatusSwitch
                            on={row.estado === "ACTIVO"}
                            onToggle={() => requestGenerationStatusChange(row)}
                            labelWhenOn="Desactivar generación"
                            labelWhenOff="Activar generación"
                          />
                        </span>
                      </Tooltip>
                      <IconActionButton
                        label="Editar datos de la citación"
                        tone="default"
                        onClick={() => setEditingItem(row)}
                      >
                        <EditIcon />
                      </IconActionButton>
                      <IconActionButton
                        label="Ver documento"
                        tone="success"
                        onClick={() => setPreviewId(row.id)}
                      >
                        <ViewIcon />
                      </IconActionButton>
                      <Tooltip content="Descargar documento">
                        <a
                          href={api.pdfGeneracionUrl(row.id)}
                          className="icon-action icon-action--warning"
                          aria-label="Descargar documento"
                        >
                          <DownloadIcon />
                        </a>
                      </Tooltip>
                    </span>
                  ),
                },
              ]}
              rows={items}
              rowKey={(row) => row.id}
              empty={<p className="cell-muted">Todavía no hay generaciones.</p>}
            />
            {page ? (
              <Pagination
                state={{
                  limit: page.limit,
                  offset: page.offset,
                  hasMore: page.hasMore,
                  count: page.count,
                }}
                onChange={(nextOffset) => setParams({ offset: nextOffset })}
              />
            ) : null}
          </>
        ) : null}
      </section>

      {previewId ? (
        <GeneracionPdfPreviewDialog
          open={Boolean(previewId)}
          pdfPreviewUrl={api.pdfGeneracionUrl(previewId, true)}
          pdfDownloadUrl={api.pdfGeneracionUrl(previewId)}
          onClose={() => setPreviewId(null)}
        />
      ) : null}

      <ConfirmDialog
        request={statusConfirmation?.request ?? null}
        pending={action.pending}
        onConfirm={confirmGenerationStatusChange}
        onCancel={() => setStatusConfirmation(null)}
      />

      <GeneracionEditDialog
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={saveGenerationDetails}
      />

      {action.notice ? (
        <div className="visually-hidden" role="status" aria-live="polite">
          {action.notice.message}
        </div>
      ) : null}
    </>
  );
}
