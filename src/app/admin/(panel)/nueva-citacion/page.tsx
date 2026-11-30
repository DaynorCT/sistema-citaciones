import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nueva citación",
};

export default function NuevaCitacionPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Nueva citación</h1>
        <p className="page-lead">
          Flujo de generación: plantilla, variables, estudiantes y PDF. En
          desarrollo.
        </p>
      </header>
    </div>
  );
}
