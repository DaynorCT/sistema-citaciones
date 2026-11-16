"use client";

import Link from "next/link";

import { useAdminQuery } from "@/components/use-admin-query";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, LoadingState } from "@/components/states";
import {
  createAdminApiClient,
  type Activation,
  type AuditLog,
  type DashboardSummary,
} from "@/lib/admin-api";
import {
  describeActivationStatus,
  describeCodeStatus,
  describeLicenseStatus,
  formatDateTime,
  formatNumber,
} from "@/lib/admin-ui";

interface DashboardData {
  summary: DashboardSummary;
  audit: AuditLog[];
  activations: Activation[];
}

async function loadDashboard(): Promise<DashboardData> {
  const api = createAdminApiClient();
  const [summary, audit, activations] = await Promise.all([
    api.dashboard(),
    api.listAuditLogs({ limit: 8 }),
    api.listActivations({ limit: 6 }),
  ]);
  return { summary, audit: audit.items, activations: activations.items };
}

export function DashboardView() {
  const { data, error, loading, reload } = useAdminQuery(loadDashboard, []);

  if (loading) return <LoadingState label="Cargando el resumen del panel…" />;
  if (error) {
    return (
      <ErrorState
        title="No se pudo cargar el resumen"
        message={error}
        action={
          <button type="button" className="btn btn--secondary" onClick={reload}>
            Reintentar
          </button>
        }
      />
    );
  }
  if (!data) return null;

  const { summary, audit, activations } = data;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Resumen del servicio de licencias</h1>
          <p>
            Docentes, licencias, códigos de activación y dispositivos
            vinculados · datos del {formatDateTime(summary.generatedAt)}
          </p>
        </div>
        <div className="page-head-actions">
          <Link className="btn btn--secondary" href="/admin/licencias">
            Ver licencias
          </Link>
          <Link className="btn btn--primary" href="/admin/codigos">
            Generar código
          </Link>
        </div>
      </div>

      <section className="kpis" aria-label="Indicadores del servicio">
        <div className="kpi">
          <p className="kpi-label">Docentes registrados</p>
          <p className="kpi-value">{formatNumber(summary.teachers.total)}</p>
          <p className="kpi-delta kpi-delta--neutral">Identidades sin datos académicos</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Licencias activas</p>
          <p className="kpi-value">{formatNumber(summary.licenses.active)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            de {formatNumber(summary.licenses.total)} emitidas
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Licencias suspendidas</p>
          <p className="kpi-value">{formatNumber(summary.licenses.suspended)}</p>
          <p className="kpi-delta kpi-delta--warning">
            {formatNumber(summary.licenses.revoked)} revocadas ·{" "}
            {formatNumber(summary.licenses.expired)} vencidas
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Códigos sin canjear</p>
          <p className="kpi-value">{formatNumber(summary.codes.available)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            de {formatNumber(summary.codes.total)} emitidos
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Dispositivos activados</p>
          <p className="kpi-value">{formatNumber(summary.activations.active)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            {formatNumber(summary.activations.revoked)} revocados ·{" "}
            {formatNumber(summary.activations.released)} liberados
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Eventos de auditoría</p>
          <p className="kpi-value">{formatNumber(summary.audit.events)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            Acciones registradas del panel
          </p>
        </div>
      </section>

      <div className="split">
        <section className="card" aria-labelledby="titulo-estados">
          <div className="card-head">
            <div>
              <h2 id="titulo-estados">Estado de las licencias y los códigos</h2>
              <p>Lectura operativa del estado actual del servicio</p>
            </div>
          </div>

          <div className="list">
            <div className="list-item">
              <div className="list-item-top">
                <strong>Licencias</strong>
                <StatusPill status={describeLicenseStatus("active")} />
              </div>
              <p>
                {formatNumber(summary.licenses.active)} activas ·{" "}
                {formatNumber(summary.licenses.suspended)} suspendidas ·{" "}
                {formatNumber(summary.licenses.revoked)} revocadas ·{" "}
                {formatNumber(summary.licenses.expired)} vencidas
              </p>
            </div>

            <div className="list-item">
              <div className="list-item-top">
                <strong>Códigos de activación</strong>
                <StatusPill status={describeCodeStatus("available")} />
              </div>
              <p>
                {formatNumber(summary.codes.available)} sin canjear ·{" "}
                {formatNumber(summary.codes.redeemed)} canjeados ·{" "}
                {formatNumber(summary.codes.revoked)} revocados ·{" "}
                {formatNumber(summary.codes.expired)} vencidos
              </p>
            </div>

            <div className="list-item">
              <div className="list-item-top">
                <strong>Dispositivos</strong>
                <StatusPill status={describeActivationStatus("active")} />
              </div>
              <p>
                {formatNumber(summary.activations.active)} activados ·{" "}
                {formatNumber(summary.activations.revoked)} revocados ·{" "}
                {formatNumber(summary.activations.released)} liberados ·{" "}
                {formatNumber(summary.activations.expired)} vencidos
              </p>
            </div>
          </div>

          <div className="card-head" style={{ marginTop: 24 }}>
            <div>
              <h2>Últimas activaciones</h2>
              <p>Dispositivos vinculados recientemente</p>
            </div>
            <div className="card-head-actions">
              <Link className="btn btn--ghost btn--sm" href="/admin/dispositivos">
                Ver dispositivos
              </Link>
            </div>
          </div>

          {activations.length === 0 ? (
            <p className="cell-muted">Todavía no hay activaciones registradas.</p>
          ) : (
            <ul className="list">
              {activations.map((activation) => (
                <li className="list-item" key={activation.id}>
                  <div className="list-item-top">
                    <strong>
                      {activation.deviceName ?? "Dispositivo sin nombre"}
                    </strong>
                    <StatusPill
                      status={describeActivationStatus(activation.status)}
                    />
                  </div>
                  <p>
                    {activation.appVersion
                      ? `Versión ${activation.appVersion} · `
                      : ""}
                    Activada el {formatDateTime(activation.activatedAt)} · última
                    verificación {formatDateTime(activation.lastVerifiedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="rail">
          <section className="card" aria-labelledby="titulo-auditoria">
            <div className="card-head">
              <div>
                <h2 id="titulo-auditoria">Auditoría reciente</h2>
                <p>Registro de cada acción del panel</p>
              </div>
              <div className="card-head-actions">
                <Link className="btn btn--ghost btn--sm" href="/admin/auditoria">
                  Ver todo
                </Link>
              </div>
            </div>

            {audit.length === 0 ? (
              <p className="cell-muted">Todavía no hay eventos registrados.</p>
            ) : (
              <ul className="list">
                {audit.map((event) => (
                  <li className="audit" key={event.id}>
                    <span
                      className={`audit-marker${
                        event.action.includes("revoked")
                          ? " audit-marker--danger"
                          : event.action.includes("created") ||
                              event.action.includes("succeeded")
                            ? " audit-marker--ok"
                            : ""
                      }`}
                      aria-hidden="true"
                    >
                      ●
                    </span>
                    <div className="audit-body">
                      <strong>{event.action}</strong>
                      <p>
                        {event.entityType} · {event.entityId}
                      </p>
                      <p className="audit-meta">
                        {formatDateTime(event.createdAt)} · {event.actorType}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
