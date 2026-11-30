"use client";

import Link from "next/link";

import { CodeIcon, GridIcon, LicenseIcon } from "@/components/icons";

export function CitacionesDashboardView() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-lead">
          Resumen del sistema de citaciones. Los indicadores se conectarán a
          Prisma en la siguiente fase.
        </p>
      </header>

      <section className="card-grid card-grid--3" aria-label="Accesos rápidos">
        <Link className="card card--link" href="/admin/nueva-citacion">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <CodeIcon />
            </span>
            Nueva citación
          </span>
          <p className="card-muted">
            Elegir plantilla, completar variables y generar PDF.
          </p>
        </Link>
        <Link className="card card--link" href="/admin/plantillas">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <LicenseIcon />
            </span>
            Plantillas
          </span>
          <p className="card-muted">Diseñar y administrar formatos de citación.</p>
        </Link>
        <Link className="card card--link" href="/admin/historial">
          <span className="card-head-title">
            <span className="card-head-title__icon" aria-hidden>
              <GridIcon />
            </span>
            Historial
          </span>
          <p className="card-muted">Consultar generaciones anteriores.</p>
        </Link>
      </section>
    </div>
  );
}
