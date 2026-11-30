import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Historial",
};

export default function HistorialPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Historial</h1>
        <p className="page-lead">
          Listado de generaciones guardadas con plantilla, versión y descargas.
          En desarrollo.
        </p>
      </header>
    </div>
  );
}
