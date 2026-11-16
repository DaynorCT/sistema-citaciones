"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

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
  formatNumber,
} from "@/lib/admin-ui";

import {
  DEFAULT_MAX_DEVICES,
  DEFAULT_OFFLINE_GRACE_HOURS,
  LICENSE_STATUS_FILTERS,
  buildLicenseListQuery,
  indexTeachers,
  loadTeacherDirectory,
  parseCreateLicenseForm,
  parseLicenseStatusFilter,
  parseTeacherIdFilter,
} from "./licenses-contract";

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
          <p>
            Vigencia, estado y política de dispositivos por docente · todas las
            acciones quedan registradas en la auditoría.
          </p>
        </div>
        <div className="page-head-actions">
          {canWrite ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setCreating((value) => !value)}
              aria-expanded={creating}
            >
              {creating ? "Cerrar formulario" : "Nueva licencia"}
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

      {creating && canWrite ? (
        <section className="card" aria-labelledby="titulo-nueva-licencia">
          <div className="card-head">
            <div>
              <h2 id="titulo-nueva-licencia">Emitir licencia</h2>
              <p>La licencia habilita el acceso de la app hasta su fecha de fin</p>
            </div>
          </div>

          {directoryError ? (
            <ErrorState
              title="No se pudo cargar el catálogo de docentes"
              message={directoryError}
              action={
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={reloadDirectory}
                >
                  Reintentar
                </button>
              }
            />
          ) : null}

          <form
            className="toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              void createLicense(event.currentTarget);
            }}
            aria-busy={action.pending}
          >
            <div className="field">
              <label htmlFor="license-teacher">Docente</label>
              <select
                id="license-teacher"
                name="teacherId"
                required
                disabled={action.pending || directoryLoading || directoryError !== null}
              >
                <option value="">Selecciona un docente</option>
                {directory?.teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.displayName}
                    {teacher.email ? ` · ${teacher.email}` : ""}
                  </option>
                ))}
              </select>
              {directory?.hasMore ? (
                <p className="hint">
                  Se listan los primeros docentes del directorio. Usa el
                  identificador del docente para asignar una licencia a otro.
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="license-starts">Inicio (opcional)</label>
              <input id="license-starts" name="startsAt" type="date" />
            </div>

            <div className="field">
              <label htmlFor="license-ends">Fin (opcional)</label>
              <input id="license-ends" name="endsAt" type="date" />
              <p className="hint">
                Sin fechas, la licencia empieza hoy y vence en 365 días.
              </p>
            </div>

            <div className="field">
              <label htmlFor="license-max-devices">Dispositivos</label>
              <input
                id="license-max-devices"
                name="maxDevices"
                type="number"
                min={1}
                max={1000}
                step={1}
                defaultValue={DEFAULT_MAX_DEVICES}
              />
            </div>

            <div className="field">
              <label htmlFor="license-offline-grace">Gracia offline (h)</label>
              <input
                id="license-offline-grace"
                name="offlineGraceHours"
                type="number"
                min={0}
                max={8760}
                step={1}
                defaultValue={DEFAULT_OFFLINE_GRACE_HOURS}
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={action.pending}
              aria-busy={action.pending}
            >
              {action.pending ? "Guardando…" : "Emitir licencia"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="card" aria-labelledby="titulo-licencias">
        <div className="card-head">
          <div>
            <h2 id="titulo-licencias">Listado de licencias</h2>
            <p>Filtros por estado y por docente · una fila por licencia</p>
          </div>
        </div>

        <div className="toolbar">
          <div
            className="chips"
            role="group"
            aria-label="Filtrar licencias por estado"
          >
            {LICENSE_STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value || "all"}
                type="button"
                className="chip"
                aria-pressed={status === filter.value}
                onClick={() =>
                  setParams({ status: filter.value, offset: undefined })
                }
              >
                {filter.label}
              </button>
            ))}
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
              caption="Licencias emitidas con su docente, estado, vigencia y política de dispositivos"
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
                        onClick={() => setCreating(true)}
                      >
                        Emitir licencia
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
                  key: "estado",
                  header: "Estado",
                  render: (license) => (
                    <>
                      <StatusPill
                        status={describeLicenseStatus(license.status)}
                      />
                      <br />
                      <span className="cell-muted">
                        Versión {formatNumber(license.version)}
                      </span>
                    </>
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
                  key: "acciones",
                  header: "Acciones",
                  render: (license) => (
                    <div className="row-actions">
                      <Link
                        className="btn btn--secondary btn--sm"
                        href={`/admin/licencias/${encodeURIComponent(license.id)}`}
                        aria-label={`Ver detalle de la licencia ${license.id}`}
                      >
                        Ver detalle
                      </Link>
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
