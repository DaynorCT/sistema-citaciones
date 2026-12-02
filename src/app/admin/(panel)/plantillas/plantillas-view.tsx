"use client";

import { useCallback, useMemo, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { IconActionButton } from "@/components/icon-action-button";
import { ArchiveIcon, CheckCircleIcon, CopyIcon, EditIcon, ViewIcon } from "@/components/icons";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { StatusSwitch } from "@/components/status-switch";
import { Tooltip } from "@/components/tooltip";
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
import { PlantillaTextosDialog } from "./plantilla-textos-dialog";

const FILTROS_ESTADO = [
  ["ACTIVO", "Activas", CheckCircleIcon],
  ["INACTIVO", "Inactivas", ArchiveIcon],
] as const;

const CONFIRMAR_ACTIVACION: ConfirmRequest = {
  title: "Activar plantilla",
  description: "La plantilla volverá a Activas y se podrá elegir en Nueva citación. ¿Querés continuar?",
  confirmLabel: "Activar",
  tone: "primary",
};

function describeEstado(estado: Plantilla["estado"]) {
  return estado === "ACTIVO"
    ? { label: "ACTIVO", tone: "success" as const, hint: "Disponible para generar." }
    : { label: "INACTIVO", tone: "neutral" as const, hint: "No aparece en nuevas generaciones." };
}

export function PlantillasView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { params, setParams } = useListParams();
  const estado: Plantilla["estado"] = params.get("estado") === "INACTIVO" ? "INACTIVO" : "ACTIVO";
  const offset = readOffset(params);

  const [creating, setCreating] = useState(false);
  const [activationTarget, setActivationTarget] = useState<Plantilla | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const closeEditor = useCallback(() => setEditingId(null), []);
  const [textosPlantilla, setTextosPlantilla] = useState<Pick<Plantilla, "id" | "nombre"> | null>(null);
  const closeTextos = useCallback(() => setTextosPlantilla(null), []);
  const action = useAdminAction();

  const { data, error, loading, reload } = useAdminQuery(
    async () => ({
      estado,
      result: await api.listPlantillas({ limit: DEFAULT_PAGE_LIMIT, offset, estado }),
    }),
    [offset, estado],
  );
  const result = data?.estado === estado ? data.result : null;
  const items = result?.items ?? [];
  const page = result?.page;

  function selectEstado(next: Plantilla["estado"]) {
    if (next === estado) return;
    setParams({ estado: next === "INACTIVO" ? next : undefined, offset: undefined });
  }

  async function createPlantilla(form: HTMLFormElement) {
    const body = new FormData(form);
    await action.run(async () => {
      const created = await api.createPlantilla({
        nombre: String(body.get("nombre") ?? "").trim(),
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
      if (estado === "INACTIVO") selectEstado("ACTIVO");
      else reload();
      return "Plantilla creada. Podés revisar los textos en el editor.";
    });
  }

  function requestStatusChange(row: Plantilla) {
    if (row.estado === "ACTIVO") void toggleActiva(row);
    else setActivationTarget(row);
  }

  async function toggleActiva(row: Plantilla) {
    await action.run(async () => {
      const next = row.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO";
      await api.updatePlantilla(row.id, { estado: next });
      if (offset > 0 && items.length === 1 && !page?.hasMore) {
        setParams({ offset: Math.max(0, offset - DEFAULT_PAGE_LIMIT) || undefined });
      } else {
        reload();
      }
      return next === "INACTIVO"
        ? "Plantilla desactivada. La encontrás en Inactivas."
        : "Plantilla activada. La encontrás en Activas.";
    }, () => setActivationTarget(null));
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
      const copy = await api.duplicatePlantilla(row.id);
      reload();
      return copy.estado === "INACTIVO" && estado === "ACTIVO"
        ? "Plantilla duplicada. La copia está en Inactivas."
        : "Plantilla duplicada.";
    });
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Plantillas</h1>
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
          <div className="card-head-actions" role="group" aria-label="Estado de las plantillas">
            {FILTROS_ESTADO.map(([value, label, Icon]) => (
              <Tooltip key={value} content={label}>
                <button
                  type="button"
                  className="icon-action plantilla-estado-filtro"
                  aria-label={label}
                  aria-pressed={estado === value}
                  disabled={action.pending}
                  onClick={() => selectEstado(value)}
                >
                  <Icon />
                </button>
              </Tooltip>
            ))}
          </div>
        </div>

        {!error && (loading || !result) ? <LoadingState label="Cargando plantillas…" /> : null}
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

        {!loading && !error && result ? (
          <>
            <DataTable
              caption=""
              rows={items}
              rowKey={(row) => row.id}
              empty={
                <p className="cell-muted">
                  {estado === "ACTIVO" ? "No hay plantillas activas." : "No hay plantillas inactivas."}
                </p>
              }
              columns={[
                {
                  key: "nombre",
                  header: "Nombre",
                  render: (row) => (
                    <p className="table-primary">{row.nombre}</p>
                  ),
                },
                ...(estado === "ACTIVO" ? [{
                  key: "textosPlantilla",
                  header: "Textos",
                  render: (row: Plantilla) => (
                    <button
                      type="button"
                      className="plantilla-textos-trigger"
                      aria-haspopup="dialog"
                      onClick={() => setTextosPlantilla(row)}
                    >
                      Ver textos
                    </button>
                  ),
                }] : []),
                {
                  key: "fechaCreacion",
                  header: "Fecha de creación",
                  render: (row) => (
                    <p className="table-primary">{formatDateTime(row.fechaCreacion)}</p>
                  ),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (row) => {
                    const estado = describeEstado(row.estado);
                    return <StatusPill status={estado} />;
                  },
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (row) => (
                    <span className="table-actions">
                      {canWrite ? (
                        <>
                          <Tooltip content={row.estado === "ACTIVO" ? "Desactivar plantilla" : "Activar plantilla"}>
                            <span>
                              <StatusSwitch
                                on={row.estado === "ACTIVO"}
                                onToggle={() => requestStatusChange(row)}
                                labelWhenOn="Desactivar plantilla"
                                labelWhenOff="Activar plantilla"
                                disabled={action.pending}
                              />
                            </span>
                          </Tooltip>
                          {row.estado === "ACTIVO" ? (
                            <>
                              <IconActionButton
                                label="Editar plantilla"
                                onClick={() => setEditingId(row.id)}
                                disabled={action.pending}
                              >
                                <EditIcon />
                              </IconActionButton>
                              <IconActionButton
                                label="Duplicar plantilla"
                                tone="success"
                                onClick={() => duplicate(row)}
                                disabled={action.pending}
                              >
                                <CopyIcon />
                              </IconActionButton>
                            </>
                          ) : null}
                        </>
                      ) : row.estado === "ACTIVO" ? (
                        <IconActionButton
                          label="Ver plantilla"
                          onClick={() => setEditingId(row.id)}
                          disabled={action.pending}
                        >
                          <ViewIcon />
                        </IconActionButton>
                      ) : null}
                    </span>
                  ),
                },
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

      {textosPlantilla ? (
        <PlantillaTextosDialog
          key={textosPlantilla.id}
          plantillaId={textosPlantilla.id}
          nombre={textosPlantilla.nombre}
          load={api.getPlantilla}
          onClose={closeTextos}
        />
      ) : null}

      <ConfirmDialog
        request={activationTarget ? CONFIRMAR_ACTIVACION : null}
        pending={action.pending}
        onConfirm={() => {
          if (activationTarget) void toggleActiva(activationTarget);
        }}
        onCancel={() => setActivationTarget(null)}
      />

      <PlantillaCreateDialog
        open={creating}
        pending={action.pending}
        onClose={() => setCreating(false)}
        onSubmit={createPlantilla}
      />

      <div className="plantilla-edit-dialog">
        <PlantillaEditDialog
          plantillaId={editingId}
          open={editingId !== null}
          canWrite={canWrite}
          pending={action.pending}
          onClose={closeEditor}
          onSubmit={savePlantilla}
        />
      </div>
    </>
  );
}
