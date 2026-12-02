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
import { ArchiveIcon, CheckCircleIcon, DownloadIcon, EditIcon, ViewIcon } from "@/components/icons";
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

const FILTROS_ESTADO = [
  ["ACTIVO", "Activas", CheckCircleIcon],
  ["INACTIVO", "Inactivas", ArchiveIcon],
] as const;

export function HistorialView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { params, setParams } = useListParams();
  const estado = canWrite && params.get("estado") === "INACTIVO" ? "INACTIVO" : "ACTIVO";
  const offset = readOffset(params);

  const { data, error, loading, reload } = useAdminQuery(
    async () => ({
      estado,
      result: await api.listGeneraciones({ limit: DEFAULT_PAGE_LIMIT, offset, estado }),
    }),
    [offset, estado],
  );

  const result = data?.estado === estado ? data.result : null;
  const items = result?.items ?? [];
  const page = result?.page;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<Generacion | null>(null);
  const [statusConfirmation, setStatusConfirmation] = useState<{
    item: Generacion;
    request: ConfirmRequest;
  } | null>(null);
  const action = useAdminAction();

  function requestGenerationStatusChange(item: Generacion) {
    if (item.estado === "ACTIVO") {
      void changeGenerationStatus(item);
      return;
    }
    setStatusConfirmation({
      item,
      request: {
        title: "Activar generación",
        description: "La generación volverá a Activas, donde podés ver o descargar su documento. ¿Querés continuar?",
        confirmLabel: "Activar",
        tone: "primary",
      },
    });
  }

  async function changeGenerationStatus(item: Generacion) {
    await action.run(async () => {
      await api.updateGeneracionStatus(
        item.id,
        item.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO",
      );
      setStatusConfirmation(null);
      if (offset > 0 && items.length === 1 && !page?.hasMore) {
        setParams({ offset: Math.max(0, offset - DEFAULT_PAGE_LIMIT) || undefined });
      } else {
        reload();
      }
      return item.estado === "ACTIVO"
        ? "Generación movida a Inactivas."
        : "Generación movida a Activas.";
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
        {canWrite ? (
          <div className="card-head">
            <div className="card-head-actions" role="group" aria-label="Estado de las generaciones">
              {FILTROS_ESTADO.map(([value, label, Icon]) => (
                <Tooltip key={value} content={label}>
                  <button
                    type="button"
                    className="icon-action historial-estado-filtro"
                    aria-label={label}
                    aria-pressed={estado === value}
                    disabled={action.pending}
                    onClick={() => {
                      if (value !== estado) {
                        setParams({ estado: value === "INACTIVO" ? value : undefined, offset: undefined });
                      }
                    }}
                  >
                    <Icon />
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        ) : null}
        {!error && (loading || !result) ? (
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

        {!loading && !error && result ? (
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
                      {canWrite ? (
                        <Tooltip content={row.estado === "ACTIVO" ? "Desactivar generación" : "Activar generación"}>
                          <span>
                            <StatusSwitch
                              on={row.estado === "ACTIVO"}
                              onToggle={() => requestGenerationStatusChange(row)}
                              labelWhenOn="Desactivar generación"
                              labelWhenOff="Activar generación"
                              disabled={action.pending}
                            />
                          </span>
                        </Tooltip>
                      ) : null}
                      {canWrite && row.estado === "ACTIVO" ? (
                        <IconActionButton
                          label="Editar datos de la citación"
                          onClick={() => setEditingItem(row)}
                          disabled={action.pending}
                        >
                          <EditIcon />
                        </IconActionButton>
                      ) : null}
                      {row.estado === "ACTIVO" ? (
                        <>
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
                        </>
                      ) : null}
                    </span>
                  ),
                },
              ]}
              rows={items}
              rowKey={(row) => row.id}
              empty={<p className="cell-muted">{estado === "INACTIVO" ? "No hay generaciones inactivas." : "No hay generaciones activas."}</p>}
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
        onConfirm={() => {
          if (statusConfirmation) void changeGenerationStatus(statusConfirmation.item);
        }}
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
