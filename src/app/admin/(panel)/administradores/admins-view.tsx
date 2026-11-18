"use client";

import { useMemo, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { IconActionButton } from "@/components/icon-action-button";
import { EditIcon, PauseIcon, UnlinkIcon } from "@/components/icons";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { useListParams } from "@/components/use-list-params";
import {
  createAdminApiClient,
  type Administrator,
} from "@/lib/admin-api";
import { describeAdministratorStatus, describeRole, formatDate } from "@/lib/admin-ui";
import { parseAdministratorForm } from "./admins-contract";
import { AdminCreateDialog, AdminEditDialog } from "./admin-dialogs";

export function AdministratorsView({ currentId }: { currentId: string }) {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();
  const offset = Number(params.get("offset") ?? 0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Administrator | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [pending, setPending] = useState<{ id: string; action: "suspend" | "sessions" } | null>(null);
  const action = useAdminAction();
  const admins = useAdminQuery(() => api.listAdministrators({ limit: 25, offset }), [offset]);

  function openCreate() {
    setFormError(null);
    setEditing(null);
    setCreating(true);
  }

  function closeCreate() {
    setCreating(false);
    setFormError(null);
  }

  function openEdit(administrator: Administrator) {
    setFormError(null);
    setCreating(false);
    setEditing(administrator);
  }

  function closeEdit() {
    setEditing(null);
    setFormError(null);
  }

  async function create(form: HTMLFormElement) {
    const entries = new FormData(form).entries();
    const values = Object.fromEntries(
      Array.from(entries, ([name, value]) => [name, typeof value === "string" ? value : undefined]),
    );
    const parsed = parseAdministratorForm(values, "create");
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    await action.run(async () => {
      await api.createAdministrator({
        email: parsed.value.email,
        name: parsed.value.name,
        role: parsed.value.role,
        password: parsed.value.password ?? "",
      });
      form.reset();
      closeCreate();
      admins.reload();
      return "Administrador creado correctamente.";
    });
  }

  async function update(form: HTMLFormElement, administrator: Administrator) {
    const entries = new FormData(form).entries();
    const values = Object.fromEntries(
      Array.from(entries, ([name, value]) => [name, typeof value === "string" ? value : undefined]),
    );
    const parsed = parseAdministratorForm(values, "edit");
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    await action.run(async () => {
      await api.updateAdministrator(administrator.id, {
        name: parsed.value.name,
        role: parsed.value.role,
        ...(parsed.value.password ? { password: parsed.value.password } : {}),
      });
      closeEdit();
      admins.reload();
      return "Administrador actualizado correctamente.";
    });
  }

  async function runConfirmed() {
    if (!pending) return;
    const target = pending;
    setPending(null);
    setConfirm(null);
    await action.run(async () => {
      if (target.action === "suspend") await api.suspendAdministrator(target.id, { confirm: true });
      else await api.revokeAdministratorSessions(target.id);
      admins.reload();
      return target.action === "suspend" ? "Administrador suspendido." : "Sesiones revocadas correctamente.";
    });
  }

  if (admins.loading) return <LoadingState label="Cargando administradores…" />;
  if (admins.error) {
    return (
      <ErrorState
        title="No se pudieron cargar los administradores"
        message={admins.error}
        action={
          <button type="button" className="btn btn--secondary" onClick={admins.reload}>
            Reintentar
          </button>
        }
      />
    );
  }
  const rows = admins.data?.items ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Administradores</h1>
          <p>Cuentas con acceso al panel de SIDN.</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            Nuevo administrador
          </button>
        </div>
      </div>
      <InlineNotice tone={action.notice?.tone ?? "ok"} message={action.notice?.message ?? null} />
      <section className="card">
        <DataTable
          caption="Cuentas administrativas"
          rows={rows}
          rowKey={(row) => row.id}
          empty={<p className="cell-muted">No hay administradores.</p>}
          columns={[
            {
              key: "name",
              header: "Administrador",
              render: (row) => (
                <>
                  <strong>{row.name}</strong>
                  <p className="cell-muted">{row.email}</p>
                </>
              ),
            },
            { key: "role", header: "Rol", render: (row) => describeRole(row.role) },
            { key: "created", header: "Alta", render: (row) => formatDate(row.createdAt) },
            {
              key: "status",
              header: "Estado",
              render: (row) => <StatusPill status={describeAdministratorStatus(row.status)} />,
            },
            {
              key: "actions",
              header: "Acciones",
              render: (row) => (
                <div className="row-actions">
                  <IconActionButton
                    label={`Editar administrador ${row.name}`}
                    disabled={action.pending}
                    onClick={() => openEdit(row)}
                  >
                    <EditIcon />
                  </IconActionButton>
                 
                </div>
              ),
            },
          ]}
        />
        {admins.data?.page ? (
          <Pagination
            state={admins.data.page}
            onChange={(nextOffset) => setParams({ offset: nextOffset })}
          />
        ) : null}
      </section>

      <AdminCreateDialog
        open={creating}
        pending={action.pending}
        formError={formError}
        onClose={closeCreate}
        onSubmit={create}
      />
      <AdminEditDialog
        administrator={editing}
        pending={action.pending}
        formError={formError}
        onClose={closeEdit}
        onSubmit={update}
      />
      <ConfirmDialog
        request={confirm}
        pending={action.pending}
        onCancel={() => {
          setConfirm(null);
          setPending(null);
        }}
        onConfirm={() => void runConfirmed()}
      />
    </>
  );
}