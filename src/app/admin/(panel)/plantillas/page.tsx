import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plantillas",
};

export default function PlantillasPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Plantillas</h1>
        <p className="page-lead">
          CRUD y diseñador GrapesJS. Los datos vivirán en las tablas{" "}
          <code>plantillas</code> y <code>plantillas_versiones</code>. En
          desarrollo.
        </p>
      </header>
    </div>
  );
}
