import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { HistorialView } from "@/app/admin/(panel)/historial/historial-view";

const { params, listGeneraciones } = vi.hoisted(() => ({
  params: new URLSearchParams(),
  listGeneraciones: vi.fn(async () => ({ items: [] })),
}));

vi.mock("@/lib/citaciones-api", () => ({
  createCitacionesApiClient: () => ({ listGeneraciones, pdfGeneracionUrl: () => "/pdf" }),
}));
vi.mock("@/components/use-list-params", () => ({
  useListParams: () => ({ params, setParams: vi.fn() }),
  readOffset: () => 0,
}));
vi.mock("@/components/use-admin-query", () => ({
  useAdminQuery: (load: () => Promise<unknown>, [, estado = "ACTIVO"]: [number, string?]) => {
    void load();
    const rows = { items: [{
      id: "g1", nombre: "Primera citación", estado, plantilla: { nombre: "Aula abierta" },
      plantillaVersion: { numeroVersion: 1 }, cantidadEstudiantes: 1, creadoEn: "2026-01-01T00:00:00.000Z",
    }] };
    return { data: { estado, result: rows, ...rows }, loading: false, error: null, reload: vi.fn() };
  },
}));

it("offers icon filters for writers and only the restore action for inactive generations", () => {
  const active = renderToStaticMarkup(createElement(HistorialView, { canWrite: true }));
  expect(active).toMatch(/aria-label="Activas" aria-pressed="true"[^>]*><svg/);
  expect(active).toContain('aria-label="Ver documento"');
  params.set("estado", "INACTIVO");
  try {
    const inactive = renderToStaticMarkup(createElement(HistorialView, { canWrite: true }));
    expect(inactive).toMatch(/aria-label="Inactivas" aria-pressed="true"[^>]*><svg/);
    expect(inactive).toContain('aria-label="Activar generación"');
    expect(inactive).not.toMatch(/aria-label="(?:Ver documento|Descargar documento|Editar datos de la citación)"/);
    expect(listGeneraciones).toHaveBeenLastCalledWith(expect.objectContaining({ estado: "INACTIVO" }));
    const auditor = renderToStaticMarkup(createElement(HistorialView, { canWrite: false }));
    expect(auditor).not.toMatch(/aria-label="Inactivas"|role="switch"|aria-label="Editar datos de la citación"/);
    expect(auditor).toContain('aria-label="Ver documento"');
    expect(listGeneraciones).toHaveBeenLastCalledWith(expect.objectContaining({ estado: "ACTIVO" }));
  } finally {
    params.delete("estado");
  }
});
