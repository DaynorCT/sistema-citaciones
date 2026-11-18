"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import {
  TeacherCreateDialog,
  TeacherEditDialog,
} from "./teacher-dialogs";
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
import { IconActionButton } from "@/components/icon-action-button";
import {
  CheckCircleIcon,
  EditIcon,
  GridIcon,
  PauseIcon,
} from "@/components/icons";
import { StatusSwitch } from "@/components/status-switch";
import {
  DEFAULT_PAGE_LIMIT,
  confirmationPayload,
  describeTeacherStatus,
  formatDate,
} from "@/lib/admin-ui";

const STATUS_FILTERS: { value: "" | TeacherStatus; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "active", label: "ACTIVOS" },
  { value: "suspended", label: "SUSPENDIDOS" },
];

const TEACHER_FILTER_ICON: Record<
  "" | TeacherStatus,
  () => ReactNode
> = {
  "": GridIcon,
  active: CheckCircleIcon,
  suspended: PauseIcon,
};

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
      confirmLabel: next === "suspended" ? "SUSPENDER" : "REACTIVAR",
      tone: next === "suspended" ? "warning" : "primary",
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
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setEditing(null);
              setCreating(true);
            }}
          >
            Nuevo docente
          </button>
        </div>
      </div>

      <section className="card" aria-labelledby="titulo-docentes">
        <div className="card-head">
          <div>
            <h2 id="titulo-docentes">Listado de docentes</h2>
          </div>
        </div>

        <div className="toolbar">
          <div className="chips" role="group" aria-label="Filtrar docentes por estado">
            {STATUS_FILTERS.map((filter) => {
              const Icon = TEACHER_FILTER_ICON[filter.value];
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
                      <IconActionButton
                        label="Editar docente"
                        onClick={() => {
                          setEditing(teacher);
                          setCreating(false);
                        }}
                      >
                        <EditIcon />
                      </IconActionButton>
                      <StatusSwitch
                        on={teacher.status === "active"}
                        labelWhenOn="Suspender docente"
                        labelWhenOff="Reactivar docente"
                        onToggle={() => requestStatusChange(teacher)}
                      />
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

      <TeacherCreateDialog
        open={creating}
        pending={action.pending}
        onClose={() => setCreating(false)}
        onSubmit={createTeacher}
      />

      <TeacherEditDialog
        teacher={editing}
        pending={action.pending}
        onClose={() => setEditing(null)}
        onSubmit={updateTeacher}
      />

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
