"use client";

import { useMemo, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { readOffset, useListParams } from "@/components/use-list-params";
import {
  createAdminApiClient,
  type Activation,
  type ActivationStatus,
  type Teacher,
} from "@/lib/admin-api";
import { IconActionButton } from "@/components/icon-action-button";
import { UnlinkIcon, XCircleIcon } from "@/components/icons";
import { describeActivationStatus, formatDateTime } from "@/lib/admin-ui";
import {
  ACTIVATION_STATUS_FILTERS,
  buildDeviceListQuery,
  loadDeviceTeacherDirectory,
  parseActivationStatusFilter,
  parseIdFilter,
} from "./devices-contract";

export function DevicesView({ canWrite }: { canWrite: boolean }) {
  const { params, setParams } = useListParams();
  const status = parseActivationStatusFilter(params.get("status"));
  const licenseId = parseIdFilter(params.get("licenseId"));
  const teacherId = parseIdFilter(params.get("teacherId"));
  const offset = readOffset(params);
  const api = useMemo(() => createAdminApiClient(), []);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pendingKind, setPendingKind] = useState<"revoke" | "release" | null>(null);
  const action = useAdminAction();

  const query = useMemo(
    () =>
      buildDeviceListQuery({
        status,
        ...(licenseId ? { licenseId } : {}),
        ...(teacherId ? { teacherId } : {}),
        offset,
      }),
    [offset, status, licenseId, teacherId],
  );

  const devices = useAdminQuery(
    () => api.listActivations(query),
    [offset, status, licenseId, teacherId],
  );
  const directory = useAdminQuery(
    () => loadDeviceTeacherDirectory(api.listTeachers.bind(api)),
    [],
  );

  async function transition(device: Activation, kind: "revoke" | "release") {
    try {
      await action.run(async () => {
        if (kind === "revoke") await api.revokeActivation(device.id);
        else await api.releaseActivation(device.id);
        devices.reload();
        return kind === "revoke" ? "Dispositivo revocado." : "Dispositivo liberado.";
      });
    } finally {
      setPendingId(null);
      setPendingKind(null);
      setConfirm(null);
    }
  }

  if (devices.loading) return <LoadingState label="Cargando dispositivos…" />;
  if (devices.error) {
    return (
      <ErrorState
        title="No se pudieron cargar los dispositivos"
        message={devices.error}
        action={<button className="btn btn--secondary" onClick={devices.reload}>Reintentar</button>}
      />
    );
  }
  const rows = devices.data?.items ?? [];
  const page = devices.data?.page;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dispositivos vinculados</h1>
          <p>Activaciones, versiones de la app y estado de acceso.</p>
        </div>
      </div>

      <section className="card" aria-labelledby="titulo-dispositivos">
        <div className="card-head">
          <div>
            <h2 id="titulo-dispositivos">Activaciones</h2>
            <p>El bloqueo afecta el acceso futuro sin borrar los datos locales.</p>
          </div>
        </div>

        <div className="toolbar" role="search" aria-label="Filtrar dispositivos">
          <form className="field" method="get">
            <label htmlFor="estado-dispositivo">Estado</label>
            <select id="estado-dispositivo" name="status" defaultValue={status} onChange={(event) => {
              const next = new URLSearchParams();
              if (event.target.value) next.set("status", event.target.value);
              window.location.search = next.toString();
            }}>
              {ACTIVATION_STATUS_FILTERS.map((filter) => (
                <option key={filter.value} value={filter.value}>{filter.label}</option>
              ))}
            </select>
          </form>
          <form className="field field--inline" method="get">
            <label htmlFor="licencia-dispositivo">ID de licencia</label>
            <input id="licencia-dispositivo" name="licenseId" defaultValue={licenseId ?? ""} placeholder="lic-…" />
          </form>
          <form className="field field--inline" method="get">
            <label htmlFor="docente-dispositivo">Docente</label>
            <select id="docente-dispositivo" name="teacherId" defaultValue={teacherId ?? ""}>
              <option value="">Todos</option>
              {(directory.data?.teachers ?? []).map((teacher: Teacher) => (
                <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>
              ))}
            </select>
          </form>
        </div>

        <div aria-live="polite">
          <InlineNotice
            tone={action.notice?.tone ?? "ok"}
            message={action.notice?.message ?? null}
          />
        </div>

        <DataTable
          caption="Dispositivos activos"
          rows={rows}
          rowKey={(row) => row.id}
          empty={<EmptyState title="No hay dispositivos" message="Todavía no se canjearon códigos en esta instalación." />}
          columns={[
            { key: "device", header: "Dispositivo", render: (row) => (
              <><strong>{row.deviceName ?? "Dispositivo sin nombre"}</strong><p className="cell-muted">{row.appVersion ? `SIDN ${row.appVersion}` : "Versión desconocida"}</p></>
            ) },
            { key: "activated", header: "Activación", render: (row) => formatDateTime(row.activatedAt) },
            { key: "verified", header: "Última verificación", render: (row) => formatDateTime(row.lastVerifiedAt) },
            { key: "status", header: "Estado", render: (row) => <StatusPill status={describeActivationStatus(row.status)} /> },
            { key: "actions", header: "Acciones", render: (row) => canWrite && row.status === "active" ? (
              <div className="row-actions">
                <IconActionButton
                  label={`Revocar el dispositivo ${row.deviceName ?? row.id}`}
                  tone="danger"
                  disabled={action.pending}
                  onClick={() => {
                    setPendingId(row.id);
                    setPendingKind("revoke");
                    setConfirm({
                      title: "Revocar dispositivo",
                      description: "El dispositivo perderá el acceso a SIDN. Sus datos locales no se borran.",
                      confirmLabel: "Revocar",
                      tone: "danger",
                    });
                  }}
                >
                  <XCircleIcon />
                </IconActionButton>
                <IconActionButton
                  label={`Liberar el cupo del dispositivo ${row.deviceName ?? row.id}`}
                  disabled={action.pending}
                  onClick={() => {
                    setPendingId(row.id);
                    setPendingKind("release");
                    setConfirm({
                      title: "Liberar dispositivo",
                      description: "El cupo de la licencia quedará libre para vincular otro dispositivo.",
                      confirmLabel: "Liberar",
                      tone: "warning",
                    });
                  }}
                >
                  <UnlinkIcon />
                </IconActionButton>
              </div>
            ) : <span className="cell-muted">—</span> },
          ]}
        />
        {page ? <Pagination state={page} onChange={(nextOffset) => setParams({ offset: nextOffset })} /> : null}
      </section>

      <ConfirmDialog
        request={confirm}
        pending={action.pending || pendingId !== null}
        onCancel={() => {
          setConfirm(null);
          setPendingId(null);
          setPendingKind(null);
        }}
        onConfirm={() => {
          const target = rows.find((row) => row.id === pendingId);
          if (!target || !pendingKind) return;
          void transition(target, pendingKind);
        }}
      />
    </>
  );
}
