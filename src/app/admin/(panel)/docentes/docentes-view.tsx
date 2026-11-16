"use client";

import { useMemo, useRef, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { readOffset, useListParams } from "@/components/use-list-params";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import {
  createAdminApiClient,
  type Teacher,
  type TeacherStatus,
} from "@/lib/admin-api";
import {
  DEFAULT_PAGE_LIMIT,
  confirmationPayload,
  describeTeacherStatus,
  formatDate,
} from "@/lib/admin-ui";

const STATUS_FILTERS: { value: "" | TeacherStatus; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "active", label: "Activos" },
  { value: "suspended", label: "Suspendidos" },
];

export function DocentesView() {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();
  const status = (params.get("status") ?? "") as "" | TeacherStatus;
  const offset = readOffset(params);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const action = useAdminAction();
  const pendingRef = useRef<(() => Promise<void>) | null>(null);

  const { data, error, loading, reload } = useAdminQuery(
    () =>
      api.listTeachers({
        limit: DEFAULT_PAGE_LIMIT,
        offset,
        ...(status ? { status } : {}),
      }),
    [status, offset],
  );

  async function createTeacher(form: HTMLFormElement) {
    const data = new FormData(form);
    await action.run(async () => {
      await api.createTeacher({
        externalId: String(data.get("externalId") ?? "").trim(),
        displayName: String(data.get("displayName") ?? "").trim(),
        email: String(data.get("email") ?? "").trim() || null,
      });
      form.reset();
      setCreating(false);
      reload();
      return "Docente creado correctamente.";
    });
  }

  async function updateTeacher(form: HTMLFormElement, teacher: Teacher) {
    const data = new FormData(form);
    await action.run(async () => {
      await api.updateTeacher(teacher.id, {
        displayName: String(data.get("displayName") ?? "").trim(),
        email: String(data.get("email") ?? "").trim() || null,
      });
      setEditing(null);
      reload();
      return "Docente actualizado correctamente.";
    });
  }

  async function toggleStatus(teacher: Teacher) {
    const next: TeacherStatus =
      teacher.status === "active" ? "suspended" : "active";
    await action.run(async () => {
      await api.updateTeacher(teacher.id, {
        status: next,
        // Only a suspension is destructive: it needs the explicit
        // confirmation of the shared dialog.
        ...(next === "suspended" ? confirmationPayload() : {}),
      });
      reload();
      return next === "suspended"
        ? `Docente ${teacher.displayName} suspendido.`
        : `Docente ${teacher.displayName} reactivado.`;
    });
  }

  function requestStatusChange(teacher: Teacher) {
    const next: TeacherStatus =
      teacher.status === "active" ? "suspended" : "active";
    setConfirm({
      title:
        next === "suspended"
          ? "Suspender al docente"
          : "Reactivar al docente",
      description:
        next === "suspended"
          ? `El docente ${teacher.displayName} no podrá recibir nuevas licencias hasta que se reactive.`
          : `El docente ${teacher.displayName} vuelve a poder recibir licencias.`,
      confirmLabel: next === "suspended" ? "Suspender" : "Reactivar",
      tone: next === "suspended" ? "warning" : "danger",
    });
    setEditing(null);
    pendingRef.current = () => toggleStatus(teacher);
  }

  async function confirmPending() {
    const runner = pendingRef.current;
    pendingRef.current = null;
    setConfirm(null);
    if (runner) await runner();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Docentes</h1>
          <p>
            Identidades de los docentes con licencia. El panel nunca guarda
            notas, cursos ni datos académicos.
          </p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setCreating((value) => !value)}
            aria-expanded={creating}
          >
            {creating ? "Cerrar formulario" : "Nuevo docente"}
          </button>
        </div>
      </div>

      {creating ? (
        <section className="card" aria-labelledby="titulo-nuevo-docente">
          <div className="card-head">
            <div>
              <h2 id="titulo-nuevo-docente">Registrar docente</h2>
              <p>El identificador externo es el que usa la APK del docente</p>
            </div>
          </div>

          <form
            className="toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              void createTeacher(event.currentTarget);
            }}
            aria-busy={action.pending}
          >
            <div className="field">
              <label htmlFor="teacher-external-id">Identificador externo</label>
              <input
                id="teacher-external-id"
                name="externalId"
                required
                maxLength={200}
                placeholder="DOC-0001"
              />
            </div>
            <div className="field">
              <label htmlFor="teacher-display-name">Nombre visible</label>
              <input
                id="teacher-display-name"
                name="displayName"
                required
                maxLength={200}
                placeholder="María López"
              />
            </div>
            <div className="field">
              <label htmlFor="teacher-email">Correo (opcional)</label>
              <input
                id="teacher-email"
                name="email"
                type="email"
                maxLength={254}
                placeholder="maria.lopez@educa.pe"
              />
            </div>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={action.pending}
              aria-busy={action.pending}
            >
              {action.pending ? "Guardando…" : "Crear docente"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="card" aria-labelledby="titulo-docentes">
        <div className="card-head">
          <div>
            <h2 id="titulo-docentes">Listado de docentes</h2>
            <p>Paginación y filtro por estado</p>
          </div>
        </div>

        <div className="toolbar">
          <div className="chips" role="group" aria-label="Filtrar docentes por estado">
            {STATUS_FILTERS.map((filter) => (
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
        </div>

        <InlineNotice tone={action.notice?.tone ?? "ok"} message={action.notice?.message ?? null} />

        {loading ? <LoadingState label="Cargando docentes…" /> : null}
        {error ? (
          <ErrorState
            title="No se pudieron cargar los docentes"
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
              caption="Docentes registrados en el servicio de licencias"
              rows={data.items}
              rowKey={(teacher) => teacher.id}
              empty={
                <p className="cell-muted">
                  No hay docentes con este filtro. Crea el primero para poder
                  asignarle una licencia.
                </p>
              }
              columns={[
                {
                  key: "docente",
                  header: "Docente",
                  render: (teacher) => (
                    <>
                      <span className="cell-strong">{teacher.displayName}</span>
                      <br />
                      <span className="cell-muted">
                        {teacher.email ?? "Sin correo registrado"}
                      </span>
                    </>
                  ),
                },
                {
                  key: "externo",
                  header: "Identificador externo",
                  render: (teacher) => (
                    <span className="mono">{teacher.externalId}</span>
                  ),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (teacher) => (
                    <StatusPill status={describeTeacherStatus(teacher.status)} />
                  ),
                },
                {
                  key: "alta",
                  header: "Alta",
                  render: (teacher) => (
                    <span className="cell-muted">
                      {formatDate(teacher.createdAt)}
                    </span>
                  ),
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (teacher) => (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => {
                          setEditing(teacher);
                          setCreating(false);
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className={`btn btn--sm ${
                          teacher.status === "active"
                            ? "btn--warning"
                            : "btn--secondary"
                        }`}
                        onClick={() => requestStatusChange(teacher)}
                      >
                        {teacher.status === "active" ? "Suspender" : "Reactivar"}
                      </button>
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

      {editing ? (
        <section className="card" aria-labelledby="titulo-editar-docente">
          <div className="card-head">
            <div>
              <h2 id="titulo-editar-docente">
                Editar {editing.displayName}
              </h2>
              <p>Nombre visible y correo del docente</p>
            </div>
            <div className="card-head-actions">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setEditing(null)}
              >
                Cerrar
              </button>
            </div>
          </div>

          <form
            className="toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              void updateTeacher(event.currentTarget, editing);
            }}
            aria-busy={action.pending}
          >
            <div className="field">
              <label htmlFor="edit-display-name">Nombre visible</label>
              <input
                id="edit-display-name"
                name="displayName"
                required
                maxLength={200}
                defaultValue={editing.displayName}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-email">Correo</label>
              <input
                id="edit-email"
                name="email"
                type="email"
                maxLength={254}
                defaultValue={editing.email ?? ""}
              />
            </div>
            <p className="hint">
              El estado del docente se cambia con las acciones de suspender y
              reactivar, que piden una confirmación explícita.
            </p>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={action.pending}
              aria-busy={action.pending}
            >
              {action.pending ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        </section>
      ) : null}

      <ConfirmDialog
        request={confirm}
        pending={action.pending}
        onConfirm={() => void confirmPending()}
        onCancel={() => {
          setConfirm(null);
          pendingRef.current = null;
        }}
      />
    </>
  );
}
