"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import {
  EmptyState,
  ErrorState,
  InlineNotice,
  LoadingState,
  Notice,
} from "@/components/states";
import { readOffset, useListParams } from "@/components/use-list-params";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { createAdminApiClient } from "@/lib/admin-api";
import {
  DEFAULT_PAGE_LIMIT,
  describeLicensePolicy,
  describeLicenseStatus,
  describeValidity,
} from "@/lib/admin-ui";

import { IconActionButton } from "@/components/icon-action-button";
import {
  CheckCircleIcon,
  ClockIcon,
  GridIcon,
  PauseIcon,
  ViewIcon,
  XCircleIcon,
} from "@/components/icons";
import type { LicenseStatus } from "@/lib/admin-api";

import { LicenseCreateDialog } from "./license-create-dialog";
import { LicenseDetailDialog } from "./license-detail-dialog";
import {
  LICENSE_STATUS_FILTERS,
  buildLicenseListQuery,
  indexTeachers,
  loadTeacherDirectory,
  parseCreateLicenseForm,
  parseLicenseStatusFilter,
  parseTeacherIdFilter,
} from "./licenses-contract";

const LICENSE_FILTER_ICON: Record<
  "" | LicenseStatus,
  () => ReactNode
> = {
  "": GridIcon,
  active: CheckCircleIcon,
  suspended: PauseIcon,
  revoked: XCircleIcon,
  expired: ClockIcon,
};

/**
 * Licenses list of the panel.
 *
 * The screen only reads and writes through the admin API: the filters live in
 * the URL and every mutation is validated by the server, which stays the
 * authority of the state of a license.
 */
export function LicenciasView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();

  const status = parseLicenseStatusFilter(params.get("status"));
  const teacherId = parseTeacherIdFilter(params.get("teacherId"));
  const offset = readOffset(params);

  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const action = useAdminAction();

  const { data, error, loading, reload } = useAdminQuery(
    () =>
      api.listLicenses(
        buildLicenseListQuery({
          status,
          teacherId,
          offset,
          limit: DEFAULT_PAGE_LIMIT,
        }),
      ),
    [status, teacherId, offset],
  );

  const {
    data: directory,
    error: directoryError,
    loading: directoryLoading,
    reload: reloadDirectory,
  } = useAdminQuery(
    () => loadTeacherDirectory((query) => api.listTeachers(query)),
    [],
  );

  const teacherIndex = useMemo(
    () => indexTeachers(directory?.teachers ?? []),
    [directory],
  );

  const notice = formError
    ? { tone: "error" as const, message: formError }
    : action.notice;

  const hasFilters = status !== "" || teacherId !== undefined;

  async function createLicense(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parseCreateLicenseForm(
      Object.fromEntries(data.entries()) as Record<string, string>,
    );

    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }

    setFormError(null);
    await action.run(async () => {
      const license = await api.createLicense(parsed.value);
      form.reset();
      setCreating(false);
      reload();
      return `Licencia emitida correctamente. Identificador ${license.id}.`;
    });
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Licencias</h1>
        </div>
        <div className="page-head-actions">
          {canWrite ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setFormError(null);
                setCreating(true);
              }}
            >
              Nueva licencia
            </button>
          ) : null}
        </div>
      </div>

      {!canWrite ? (
        <InlineNotice
          tone="info"
          message="Tu rol permite consultar las licencias, pero no modificarlas. La autorización de cada operación la aplica la API."
        />
      ) : null}

      <InlineNotice
        tone={notice?.tone ?? "ok"}
        message={notice?.message ?? null}
      />
      {notice?.tone === "error" ? (
        <Notice tone="error" message={notice.message} />
      ) : null}

      {detailId ? (
        <LicenseDetailDialog
          licenseId={detailId}
          canWrite={canWrite}
          onClose={() => setDetailId(null)}
          onUpdated={reload}
        />
      ) : null}

      {canWrite ? (
        <LicenseCreateDialog
          open={creating}
          pending={action.pending}
          directory={directory ?? undefined}
          directoryError={directoryError}
          directoryLoading={directoryLoading}
          formError={formError}
          onClose={() => {
            setCreating(false);
            setFormError(null);
          }}
          onReloadDirectory={reloadDirectory}
          onSubmit={createLicense}
        />
      ) : null}

      <section className="card" aria-labelledby="titulo-licencias">
        <div className="card-head">
        </div>

        <div className="toolbar">
          <div
            className="chips"
            role="group"
            aria-label="Filtrar licencias por estado"
          >
            {LICENSE_STATUS_FILTERS.map((filter) => {
              const Icon = LICENSE_FILTER_ICON[filter.value];
              return (
                <button
                  key={filter.value || "all"}
                  type="button"
                  className="chip"
                  aria-pressed={status === filter.value}
                  onClick={() =>
                    setParams({ status: filter.value, offset: undefined })
                  }
                >
                  <span className="chip-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  {filter.label}
                </button>
              );
            })}
          </div>

          <div className="field field--inline">
            <label htmlFor="filtro-docente">Docente</label>
            <select
              id="filtro-docente"
              value={teacherId ?? ""}
              disabled={directoryLoading}
              onChange={(event) =>
                setParams({
                  teacherId: event.target.value,
                  offset: undefined,
                })
              }
            >
              <option value="">Todos los docentes</option>
              {teacherId && !teacherIndex.has(teacherId) ? (
                <option value={teacherId}>Docente {teacherId}</option>
              ) : null}
              {directory?.teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.displayName}
                </option>
              ))}
            </select>
          </div>

          {hasFilters ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() =>
                setParams({
                  status: undefined,
                  teacherId: undefined,
                  offset: undefined,
                })
              }
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>

        {directoryError ? (
          <InlineNotice
            tone="error"
            message="No se pudo cargar el catálogo de docentes: los nombres pueden no aparecer en el listado."
          />
        ) : null}

        {loading ? <LoadingState label="Cargando licencias…" /> : null}

        {error ? (
          <ErrorState
            title="No se pudieron cargar las licencias"
            message={error}
            action={
              <button type="button" className="btn btn--secondary" onClick={reload}>
                Reintentar
              </button>
            }
          />
        ) : null}

        {data ? (
          <>
            <DataTable
              caption=""
              rows={data.items}
              rowKey={(license) => license.id}
              empty={
                <EmptyState
                  title="No hay licencias para mostrar"
                  message={
                    hasFilters
                      ? "Ninguna licencia coincide con los filtros aplicados. Ajusta el filtro de estado o de docente."
                      : "Todavía no hay licencias emitidas. Emite la primera licencia para habilitar el acceso de un docente."
                  }
                  action={
                    canWrite && !hasFilters ? (
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setFormError(null);
                          setCreating(true);
                        }}
                      >
                        Nueva licencia
                      </button>
                    ) : undefined
                  }
                />
              }
              columns={[
                {
                  key: "docente",
                  header: "Docente",
                  render: (license) => {
                    const teacher = teacherIndex.get(license.teacherId);
                    return (
                      <>
                        <span className="cell-strong">
                          {teacher?.displayName ?? "Docente no disponible"}
                        </span>
                        <br />
                        <span className="cell-muted">
                          {teacher?.email ?? license.teacherId}
                        </span>
                      </>
                    );
                  },
                },
                {
                  key: "licencia",
                  header: "Licencia",
                  render: (license) => (
                    <Link
                      href={`/admin/licencias/${encodeURIComponent(license.id)}`}
                      className="mono"
                      aria-label={`Abrir la licencia ${license.id}`}
                    >
                      {license.id}
                    </Link>
                  ),
                },
                {
                  key: "vigencia",
                  header: "Vigencia",
                  render: (license) => (
                    <span className="cell-muted">
                      {describeValidity(license.startsAt, license.endsAt)}
                    </span>
                  ),
                },
                {
                  key: "politica",
                  header: "Dispositivos y gracia",
                  render: (license) => (
                    <span className="cell-muted">
                      {describeLicensePolicy(
                        license.maxDevices,
                        license.offlineGraceHours,
                      )}
                    </span>
                  ),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (license) => (
                    <StatusPill
                      status={describeLicenseStatus(license.status)}
                    />
                  ),
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (license) => (
                    <div className="row-actions">
                      <IconActionButton
                        label={`Ver detalle de la licencia ${license.id}`}
                        onClick={() => setDetailId(license.id)}
                      >
                        <ViewIcon />
                      </IconActionButton>
                    </div>
                  ),
                },
              ]}
            />

            <Pagination
              state={{
                limit: data.page.limit,
                offset: data.page.offset,
                count: data.page.count,
                hasMore: data.page.hasMore,
              }}
              busy={loading}
              onChange={(next) => setParams({ offset: next })}
            />
          </>
        ) : null}
      </section>
    </>
  );
}
