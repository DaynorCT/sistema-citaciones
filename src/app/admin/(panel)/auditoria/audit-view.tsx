"use client";

import { useMemo } from "react";

import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { ErrorState, LoadingState } from "@/components/states";
import { readOffset, useListParams } from "@/components/use-list-params";
import { useAdminQuery } from "@/components/use-admin-query";
import { createAdminApiClient, type AuditLog } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/admin-ui";
import {
  AUDIT_ACTOR_FILTERS,
  buildAuditQuery,
  parseAuditActorType,
  parseAuditText,
} from "./audit-contract";

export function AuditView() {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();
  const actorType = parseAuditActorType(params.get("actorType"));
  const action = parseAuditText(params.get("action"));
  const entityType = parseAuditText(params.get("entityType"));
  const entityId = parseAuditText(params.get("entityId"));
  const offset = readOffset(params);
  const query = useMemo(() => buildAuditQuery({
    actorType,
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    offset,
  }), [actorType, action, entityType, entityId, offset]);
  const audit = useAdminQuery(
    () => api.listAuditLogs(query),
    [actorType, action, entityType, entityId, offset],
  );

  if (audit.loading) return <LoadingState label="Cargando auditoría…" />;
  if (audit.error) {
    return (
      <ErrorState
        title="No se pudo cargar la auditoría"
        message={audit.error}
        action={<button className="btn btn--secondary" onClick={audit.reload}>Reintentar</button>}
      />
    );
  }
  const rows = audit.data?.items ?? [];
  const page = audit.data?.page;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Auditoría</h1>
          <p>Historial de acciones administrativas y del sistema de licencias.</p>
        </div>
      </div>
      <section className="card" aria-labelledby="titulo-auditoria-panel">
        <div className="card-head"><div><h2 id="titulo-auditoria-panel">Eventos registrados</h2><p>Los metadatos no incluyen contraseñas, hashes ni tokens.</p></div></div>
        <div className="toolbar" role="search" aria-label="Filtrar auditoría">
          <div className="field field--inline">
            <label htmlFor="audit-actor">Actor</label>
            <select id="audit-actor" value={actorType} onChange={(event) => setParams({ actorType: event.target.value, offset: undefined })}>
              {AUDIT_ACTOR_FILTERS.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
            </select>
          </div>
          <div className="field field--inline">
            <label htmlFor="audit-action">Acción</label>
            <input id="audit-action" defaultValue={action ?? ""} onBlur={(event) => setParams({ action: event.target.value, offset: undefined })} placeholder="license.revoked" />
          </div>
          <div className="field field--inline">
            <label htmlFor="audit-entity-type">Tipo de recurso</label>
            <input id="audit-entity-type" defaultValue={entityType ?? ""} onBlur={(event) => setParams({ entityType: event.target.value, offset: undefined })} placeholder="license" />
          </div>
          <div className="field field--inline">
            <label htmlFor="audit-entity-id">ID del recurso</label>
            <input id="audit-entity-id" defaultValue={entityId ?? ""} onBlur={(event) => setParams({ entityId: event.target.value, offset: undefined })} placeholder="lic-…" />
          </div>
        </div>
        <DataTable
          caption="Eventos de auditoría"
          rows={rows}
          rowKey={(row: AuditLog) => row.id}
          empty={<p className="cell-muted">No hay eventos para estos filtros.</p>}
          columns={[
            { key: "date", header: "Fecha", render: (row) => formatDateTime(row.createdAt) },
            { key: "action", header: "Acción", render: (row) => <strong>{row.action}</strong> },
            { key: "actor", header: "Actor", render: (row) => `${row.actorType}${row.actorId ? ` · ${row.actorId}` : ""}` },
            { key: "resource", header: "Recurso", render: (row) => `${row.entityType} · ${row.entityId}` },
            { key: "details", header: "Detalles", render: (row) => <code className="audit-metadata">{JSON.stringify(row.metadata)}</code> },
          ]}
        />
        {page ? <Pagination state={page} onChange={(nextOffset) => setParams({ offset: nextOffset })} /> : null}
      </section>
    </>
  );
}
