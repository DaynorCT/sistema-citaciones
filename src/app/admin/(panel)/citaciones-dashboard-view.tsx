"use client";

import Link from "next/link";
import { useMemo } from "react";

import { CodeIcon, GridIcon, LicenseIcon } from "@/components/icons";
import { ErrorState, LoadingState } from "@/components/states";
import { useAdminQuery } from "@/components/use-admin-query";
import { createCitacionesApiClient } from "@/lib/citaciones-api";
import { describeError, formatDateTime, formatNumber } from "@/lib/admin-ui";

export function CitacionesDashboardView() {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { data, error, loading, reload } = useAdminQuery(
    () => api.dashboard(),
    [],
  );

  if (loading && !data) {
    return <LoadingState label="Cargando resumen…" />;
  }

  if (error) {
    return (
      <ErrorState
        message={describeError(error)}
        action={
          <button type="button" className="btn btn--secondary" onClick={reload}>
            Reintentar
          </button>
        }
      />
    );
  }

  const summary = data!;

  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-lead">
          Resumen del sistema de citaciones (actualizado{" "}
          {formatDateTime(summary.generatedAt)}).
        </p>
      </header>

      <section className="card-grid card-grid--3" aria-label="Indicadores">
        <div className="card">
          <p className="kpi-label">Plantillas activas</p>
          <p className="kpi-value">{formatNumber(summary.plantillas.activas)}</p>
          <p className="card-muted">
            de {formatNumber(summary.plantillas.total)} registradas
          </p>
        </div>
        <div className="card">
          <p className="kpi-label">Generaciones</p>
          <p className="kpi-value">{formatNumber(summary.generaciones.total)}</p>
          <p className="card-muted">Total en historial</p>
        </div>
        <div className="card">
          <p className="kpi-label">Acceso rápido</p>
          <Link className="btn btn--primary btn--sm" href="/admin/nueva-citacion">
            Nueva citación
          </Link>
        </div>
      </section>

      <section className="card" aria-label="Generaciones recientes">
        <div className="card-head">
          <h2>Generaciones recientes</h2>
        </div>
        {summary.generaciones.recientes.length === 0 ? (
          <p className="cell-muted">Todavía no hay generaciones.</p>
        ) : (
          <ul className="stack-list">
            {summary.generaciones.recientes.map((g) => (
              <li key={g.id}>
                <strong>{g.nombre}</strong> — {g.plantilla.nombre} ·{" "}
                {formatNumber(g.cantidadEstudiantes)} estudiantes ·{" "}
                {formatDateTime(g.creadoEn)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card-grid card-grid--3" aria-label="Accesos rápidos">
        <Link className="card card--link" href="/admin/nueva-citacion">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <CodeIcon />
            </span>
            Nueva citación
          </span>
        </Link>
        <Link className="card card--link" href="/admin/plantillas">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <LicenseIcon />
            </span>
            Plantillas
          </span>
        </Link>
        <Link className="card card--link" href="/admin/historial">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <GridIcon />
            </span>
          Historial
          </span>
        </Link>
      </section>
    </div>
  );
}
