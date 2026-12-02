"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";

import { AuditIcon, ClockIcon, LicenseIcon } from "@/components/icons";
import { ErrorState, LoadingState } from "@/components/states";
import { useAdminQuery } from "@/components/use-admin-query";
import { createCitacionesApiClient } from "@/lib/citaciones-api";
import { describeError, formatDateTime, formatNumber } from "@/lib/admin-ui";

import styles from "./citaciones-dashboard.module.css";

function Metric({ label, value, detail, icon, positive = false }: {
  label: string;
  value: number;
  detail: string;
  icon: ReactNode;
  positive?: boolean;
}) {
  return (
    <article className={`card ${styles.metric}`}>
      <span className={`${styles.tile} ${positive ? styles.positive : styles.neutral}`} aria-hidden="true">
        {icon}
      </span>
      <h2 className="kpi-label">{label}</h2>
      <p className="kpi-value">{formatNumber(value)}</p>
      <p className={styles.metricDetail}>{detail}</p>
    </article>
  );
}

function ModuleLink({ href, title, description, icon }: {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <Link className={`card ${styles.moduleLink}`} href={href}>
      <span className={styles.tile} aria-hidden="true">{icon}</span>
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <svg className={styles.arrow} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12h15m-6-6 6 6-6 6" />
      </svg>
    </Link>
  );
}

export function CitacionesDashboardView() {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { data, error, reload } = useAdminQuery(() => api.dashboard(), []);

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

  if (!data) return <LoadingState label="Cargando resumen…" />;

  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Sistema de citaciones</p>
        <h1>Dashboard</h1>
        <p className={styles.updated}>
          Actualizado el <time dateTime={data.generatedAt}>{formatDateTime(data.generatedAt)}</time>
        </p>
      </header>

      <section className={styles.overview} aria-label="Acción principal e indicadores">
        <article className={`card ${styles.primaryCard}`}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <div>
            <h2>Nueva citación</h2>
            <p>Prepará una citación para un curso.</p>
          </div>
          <Link className="btn btn--secondary" href="/admin/nueva-citacion">
            Empezar una citación
          </Link>
        </article>
        <Metric
          label="Plantillas activas"
          value={data.plantillas.activas}
          detail={`de ${formatNumber(data.plantillas.total)} plantillas registradas`}
          icon={<LicenseIcon />}
          positive
        />
        <Metric
          label="Generaciones"
          value={data.generaciones.total}
          detail="Total en historial"
          icon={<AuditIcon />}
        />
      </section>

      <div className={styles.lower}>
        <section className="card" aria-labelledby="actividad-reciente">
          <div className="card-head">
            <div>
              <h2 id="actividad-reciente">Actividad reciente</h2>
              <p>Últimas generaciones de citaciones</p>
            </div>
          </div>
          {data.generaciones.recientes.length === 0 ? (
            <p className="cell-muted">Todavía no hay generaciones.</p>
          ) : (
            <ol role="list">
              {data.generaciones.recientes.map((generacion) => (
                <li key={generacion.id} className={styles.activityRow}>
                  <div>
                    <strong>{generacion.nombre}</strong>
                    <small>{generacion.plantilla.nombre}</small>
                  </div>
                  <span className={styles.count}>{formatNumber(generacion.cantidadEstudiantes)} estudiantes</span>
                  <time dateTime={generacion.creadoEn}>{formatDateTime(generacion.creadoEn)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>

        <nav className={styles.shortcuts} aria-label="Accesos a módulos">
          <ModuleLink href="/admin/plantillas" title="Plantillas" description="Consultar y administrar formatos" icon={<LicenseIcon />} />
          <ModuleLink href="/admin/historial" title="Historial" description="Ver citaciones y descargar documentos" icon={<ClockIcon />} />
        </nav>
      </div>
    </div>
  );
}
