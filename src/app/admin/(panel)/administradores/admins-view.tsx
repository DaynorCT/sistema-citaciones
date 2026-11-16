"use client";

import { useMemo, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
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
import { ADMIN_ROLE_OPTIONS, parseAdministratorForm } from "./admins-contract";

export function AdministratorsView({ currentId }: { currentId: string }) {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();
  const offset = Number(params.get("offset") ?? 0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Administrator | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [pending, setPending] = useState<{ id: string; action: "suspend" | "sessions" } | null>(null);
  const action = useAdminAction();
  const admins = useAdminQuery(() => api.listAdministrators({ limit: 25, offset }), [offset]);

  async function create(form: HTMLFormElement) {
    const entries = new FormData(form).entries();
    const values = Object.fromEntries(
      Array.from(entries, ([name, value]) => [name, typeof value === "string" ? value : undefined]),
    );
    const parsed = parseAdministratorForm(values, "create");
    if (!parsed.ok) return;
    await action.run(async () => {
      await api.createAdministrator({
        email: parsed.value.email,
        name: parsed.value.name,
        role: parsed.value.role,
        password: parsed.value.password ?? "",
      });
      form.reset();
      setCreating(false);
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
    if (!parsed.ok) return;
    await action.run(async () => {
      await api.updateAdministrator(administrator.id, {
        name: parsed.value.name,
        role: parsed.value.role,
        ...(parsed.value.password ? { password: parsed.value.password } : {}),
      });
      setEditing(null);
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
  if (admins.error) return <ErrorState title="No se pudieron cargar los administradores" message={admins.error} action={<button className="btn btn--secondary" onClick={admins.reload}>Reintentar</button>} />;
  const rows = admins.data?.items ?? [];

  return (
    <>
      <div className="page-head"><div><h1>Administradores</h1><p>Cuentas con acceso al panel de SIDN.</p></div><div className="page-head-actions"><button className="btn btn--primary" onClick={() => setCreating((value) => !value)}>Nuevo administrador</button></div></div>
      <InlineNotice tone={action.notice?.tone ?? "ok"} message={action.notice?.message ?? null} />
      {creating ? <section className="card"><h2>Crear administrador</h2><form className="toolbar" onSubmit={(event) => { event.preventDefault(); void create(event.currentTarget); }}>
        <div className="field"><label htmlFor="new-admin-email">Correo</label><input id="new-admin-email" name="email" type="email" required /></div>
        <div className="field"><label htmlFor="new-admin-name">Nombre</label><input id="new-admin-name" name="name" required /></div>
        <div className="field"><label htmlFor="new-admin-role">Rol</label><select id="new-admin-role" name="role" defaultValue="admin">{ADMIN_ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        <div className="field"><label htmlFor="new-admin-password">Contraseña</label><input id="new-admin-password" name="password" type="password" minLength={12} required /></div>
        <button className="btn btn--primary" disabled={action.pending}>Crear</button>
      </form></section> : null}
      <section className="card"><DataTable caption="Cuentas administrativas" rows={rows} rowKey={(row) => row.id} empty={<p className="cell-muted">No hay administradores.</p>} columns={[
        { key: "name", header: "Administrador", render: (row) => <><strong>{row.name}</strong><p className="cell-muted">{row.email}</p></> },
        { key: "role", header: "Rol", render: (row) => describeRole(row.role) },
        { key: "status", header: "Estado", render: (row) => <StatusPill status={describeAdministratorStatus(row.status)} /> },
        { key: "created", header: "Alta", render: (row) => formatDate(row.createdAt) },
        { key: "actions", header: "Acciones", render: (row) => row.id === currentId ? <span className="cell-muted">Sesión actual</span> : <div className="row-actions"><button className="btn btn--secondary btn--sm" onClick={() => setEditing(row)}>Editar</button><button className="btn btn--warning btn--sm" onClick={() => { setPending({ id: row.id, action: "suspend" }); setConfirm({ title: "Suspender administrador", description: "La cuenta no podrá iniciar sesión y sus sesiones activas serán revocadas.", confirmLabel: "Suspender", tone: "warning" }); }}>Suspender</button><button className="btn btn--secondary btn--sm" onClick={() => { setPending({ id: row.id, action: "sessions" }); setConfirm({ title: "Revocar sesiones", description: "Las sesiones activas de esta cuenta se cerrarán.", confirmLabel: "Revocar sesiones", tone: "danger" }); }}>Revocar sesiones</button></div> },
      ]} />
      {editing ? <section className="card"><h2>Editar {editing.name}</h2><form className="toolbar" onSubmit={(event) => { event.preventDefault(); void update(event.currentTarget, editing); }}><div className="field"><label htmlFor="edit-admin-name">Nombre</label><input id="edit-admin-name" name="name" defaultValue={editing.name} required /></div><div className="field"><label htmlFor="edit-admin-role">Rol</label><select id="edit-admin-role" name="role" defaultValue={editing.role}>{ADMIN_ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div><div className="field"><label htmlFor="edit-admin-password">Nueva contraseña (opcional)</label><input id="edit-admin-password" name="password" type="password" minLength={12} /></div><button className="btn btn--primary">Guardar</button></form></section> : null}
      {admins.data?.page ? <Pagination state={admins.data.page} onChange={(nextOffset) => setParams({ offset: nextOffset })} /> : null}</section>
      <ConfirmDialog request={confirm} pending={action.pending} onCancel={() => setConfirm(null)} onConfirm={() => void runConfirmed()} />
    </>
  );
}
