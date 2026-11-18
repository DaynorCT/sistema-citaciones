"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import {
  CheckCircleIcon,
  ClockIcon,
  CodeIcon,
  DeviceIcon,
  GridIcon,
  LicenseIcon,
  PauseIcon,
  TeachersIcon,
  UnlinkIcon,
  XCircleIcon,
} from "@/components/icons";
import { useAdminQuery } from "@/components/use-admin-query";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, LoadingState } from "@/components/states";
import {
  createAdminApiClient,
  type Activation,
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
  activations: Activation[];
}

function KpiLabel({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <p className="kpi-label">
      <span className="kpi-label__icon" aria-hidden>
        {icon}
      </span>
      {children}
    </p>
  );
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <span className="card-head-title">
      <span className="card-head-title__icon" aria-hidden>
        {icon}
      </span>
      {children}
    </span>
  );
}

function ListBlockTitle({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <strong className="dashboard-list-title">
      <span className="dashboard-list-title__icon" aria-hidden>
        {icon}
      </span>
      {children}
    </strong>
  );
}

function StatChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="dashboard-stat-chip">
      <span className="dashboard-stat-chip__icon" aria-hidden>
        {icon}
      </span>
      {children}
    </span>
  );
}

async function loadDashboard(): Promise<DashboardData> {
  const api = createAdminApiClient();
  const [summary, activations] = await Promise.all([
    api.dashboard(),
    api.listActivations({ limit: 6 }),
  ]);
  return { summary, activations: activations.items };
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

  const { summary, activations } = data;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Inicio</h1>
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
          <KpiLabel icon={<TeachersIcon />}>Docentes registrados</KpiLabel>
          <p className="kpi-value">{formatNumber(summary.teachers.total)}</p>
          <p className="kpi-delta kpi-delta--neutral">Identidades sin datos académicos</p>
        </div>
        <div className="kpi">
          <KpiLabel icon={<LicenseIcon />}>Licencias activas</KpiLabel>
          <p className="kpi-value">{formatNumber(summary.licenses.active)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            de {formatNumber(summary.licenses.total)} emitidas
          </p>
        </div>
        <div className="kpi">
          <KpiLabel icon={<PauseIcon />}>Licencias suspendidas</KpiLabel>
          <p className="kpi-value">{formatNumber(summary.licenses.suspended)}</p>
          <p className="kpi-delta kpi-delta--warning">
            {formatNumber(summary.licenses.revoked)} revocadas ·{" "}
            {formatNumber(summary.licenses.expired)} vencidas
          </p>
        </div>
        <div className="kpi">
          <KpiLabel icon={<CodeIcon />}>Códigos sin canjear</KpiLabel>
          <p className="kpi-value">{formatNumber(summary.codes.available)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            de {formatNumber(summary.codes.total)} emitidos
          </p>
        </div>
        <div className="kpi">
          <KpiLabel icon={<DeviceIcon />}>Dispositivos activos</KpiLabel>
          <p className="kpi-value">{formatNumber(summary.activations.active)}</p>
          <p className="kpi-delta kpi-delta--neutral">
            {formatNumber(summary.activations.revoked)} revocados ·{" "}
            {formatNumber(summary.activations.released)} liberados
          </p>
        </div>
      </section>

      <section className="card" aria-labelledby="titulo-estados">
          <div className="card-head">
            <div>
              <h2 id="titulo-estados">
                <SectionTitle icon={<GridIcon />}>
                  Estado de las licencias y los códigos
                </SectionTitle>
              </h2>
              <p>Lectura operativa del estado actual del servicio</p>
            </div>
          </div>

          <div className="list dashboard-status-list">
            <div className="list-item">
              <div className="list-item-top">
                <ListBlockTitle icon={<LicenseIcon />}>Licencias</ListBlockTitle>
                <StatusPill status={describeLicenseStatus("active")} />
              </div>
              <div className="dashboard-stat-chips">
                <StatChip icon={<CheckCircleIcon />}>
                  {formatNumber(summary.licenses.active)} activas
                </StatChip>
                <StatChip icon={<PauseIcon />}>
                  {formatNumber(summary.licenses.suspended)} suspendidas
                </StatChip>
                <StatChip icon={<XCircleIcon />}>
                  {formatNumber(summary.licenses.revoked)} revocadas
                </StatChip>
                <StatChip icon={<ClockIcon />}>
                  {formatNumber(summary.licenses.expired)} vencidas
                </StatChip>
              </div>
            </div>

            <div className="list-item">
              <div className="list-item-top">
                <ListBlockTitle icon={<CodeIcon />}>Códigos de activación</ListBlockTitle>
                <StatusPill status={describeCodeStatus("available")} />
              </div>
              <div className="dashboard-stat-chips">
                <StatChip icon={<CodeIcon />}>
                  {formatNumber(summary.codes.available)} sin canjear
                </StatChip>
                <StatChip icon={<CheckCircleIcon />}>
                  {formatNumber(summary.codes.redeemed)} canjeados
                </StatChip>
                <StatChip icon={<XCircleIcon />}>
                  {formatNumber(summary.codes.revoked)} revocados
                </StatChip>
                <StatChip icon={<ClockIcon />}>
                  {formatNumber(summary.codes.expired)} vencidos
                </StatChip>
              </div>
            </div>

            <div className="list-item">
              <div className="list-item-top">
                <ListBlockTitle icon={<DeviceIcon />}>Dispositivos</ListBlockTitle>
                <StatusPill status={describeActivationStatus("active")} />
              </div>
              <div className="dashboard-stat-chips">
                <StatChip icon={<CheckCircleIcon />}>
                  {formatNumber(summary.activations.active)} activos
                </StatChip>
                <StatChip icon={<XCircleIcon />}>
                  {formatNumber(summary.activations.revoked)} revocados
                </StatChip>
                <StatChip icon={<UnlinkIcon />}>
                  {formatNumber(summary.activations.released)} liberados
                </StatChip>
                <StatChip icon={<ClockIcon />}>
                  {formatNumber(summary.activations.expired)} vencidos
                </StatChip>
              </div>
            </div>
          </div>

          <div className="card-head" style={{ marginTop: 24 }}>
            <div>
              <h2>
                <SectionTitle icon={<DeviceIcon />}>Últimas activaciones</SectionTitle>
              </h2>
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
                    <ListBlockTitle icon={<DeviceIcon />}>
                      {activation.deviceName ?? "Dispositivo sin nombre"}
                    </ListBlockTitle>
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
    </>
  );
}
