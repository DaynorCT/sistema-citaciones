import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { CitacionesDashboardView } from "@/app/admin/(panel)/citaciones-dashboard-view";

const { recent } = vi.hoisted(() => ({
  recent: [{
    id: "g1",
    nombre: "Reunión de Lenguas",
    cantidadEstudiantes: 28,
    creadoEn: "2026-06-12T15:20:00.000Z",
    plantilla: { nombre: "Aula abierta — Lenguas" },
  }],
}));

vi.mock("@/components/use-admin-query", () => ({
  useAdminQuery: () => ({
    data: {
      generatedAt: "2026-06-12T15:20:00.000Z",
      plantillas: { activas: 4, total: 6 },
      generaciones: { total: 12, recientes: recent },
    },
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

it("places one primary citation shortcut ahead of the indicators and recent activity", () => {
  const dashboard = renderToStaticMarkup(createElement(CitacionesDashboardView));
  expect(dashboard.match(/href="\/admin\/nueva-citacion"/g)).toHaveLength(1);
  expect(dashboard).toMatch(/<h2[^>]*>Nueva citación<\/h2>[\s\S]*>Empezar una citación<\/a>[\s\S]*Plantillas activas[\s\S]*Generaciones[\s\S]*Actividad reciente/);
  expect(dashboard).toMatch(/Plantillas activas<\/h2>[\s\S]*>4<\/p>[\s\S]*de 6 plantillas registradas/);
  expect(dashboard).toMatch(/Generaciones<\/h2>[\s\S]*>12<\/p>/);
  expect(dashboard).toContain("Reunión de Lenguas");
  expect(dashboard).toContain("Aula abierta — Lenguas");
  expect(dashboard).toContain("28 estudiantes");
  expect(dashboard).toContain('<time dateTime="2026-06-12T15:20:00.000Z"');
  expect(dashboard).toContain('href="/admin/plantillas"');
  expect(dashboard).toContain('href="/admin/historial"');
});

it("keeps the empty-state message when there is no recent activity", () => {
  const entries = recent.splice(0);
  try {
    const dashboard = renderToStaticMarkup(createElement(CitacionesDashboardView));
    expect(dashboard).toContain("Todavía no hay generaciones.");
    expect(dashboard).not.toContain("Reunión de Lenguas");
  } finally {
    recent.push(...entries);
  }
});
