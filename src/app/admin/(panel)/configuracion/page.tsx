import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Configuración",
};

export default function ConfiguracionPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <h1 className="page-title">Configuración</h1>
        <p className="page-lead">
          Institución, logotipo y preferencias de impresión (tabla{" "}
          <code>configuraciones</code>). En desarrollo.
        </p>
      </header>
    </div>
  );
}
