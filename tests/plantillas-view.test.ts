import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PlantillaCreateDialog } from "@/app/admin/(panel)/plantillas/plantilla-create-dialog";
import { PlantillasView } from "@/app/admin/(panel)/plantillas/plantillas-view";

const { item, invitation } = vi.hoisted(() => {
  const invitation = `${"Texto de la invitación. ".repeat(12)}Fin completo.`;
  return {
    invitation,
    item: {
      id: "plantilla-1",
      nombre: "Aula abierta",
      descripcion: "Descripción guardada de la plantilla",
      estado: "ACTIVO",
      citacionTitulo: "Título configurado",
      pdfInvitacionResumen: "Resumen de la invitación",
      fechaCreacion: "2026-01-01T00:00:00.000Z",
      usuarioCreacionNombre: "Administración",
      version: {
        proyectoGrapes: JSON.stringify({
          pdf: {
            citacion_titulo: "Título configurado",
            etiqueta_nombre: "Estudiante:",
            etiqueta_curso: "Curso:",
            texto_invitacion: invitation,
            texto_fin_con_temas: ", para conversar sobre:",
            texto_fin_sin_temas: ".",
            simbolo_tema: "×",
            etiqueta_tema_rendimiento: "RENDIMIENTO",
            etiqueta_tema_comportamiento: "COMPORTAMIENTO",
            etiqueta_tema_otros: "OTROS",
            texto_cierre: "Cierre configurado",
          },
        }),
      },
    },
  };
});

vi.mock("@/components/use-list-params", () => ({
  useListParams: () => ({ params: new URLSearchParams(), setParams: vi.fn() }),
  readOffset: () => 0,
}));

vi.mock("@/components/use-admin-query", () => ({
  useAdminQuery: (_loader: unknown, [key]: [number | string]) => ({
    data: key === item.id ? item : { items: [item] },
    error: null,
    loading: false,
    reload: vi.fn(),
  }),
}));

describe("Plantillas", () => {
  it("omits the description from the creation form", () => {
    const form = renderToStaticMarkup(createElement(PlantillaCreateDialog, {
      open: true,
      pending: false,
      onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    expect(form).toContain('name="nombre"');
    expect(form).not.toContain('name="descripcion"');
  });

  it("shows the PDF text fields without explaining internal variables", () => {
    const form = renderToStaticMarkup(createElement(PlantillaCreateDialog, {
      open: true,
      pending: false,
      onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    expect(form).toContain('name="citacion_titulo"');
    expect(form).not.toContain("Al crear se registran también las");
    expect(form).not.toContain("Los valores vienen al generar la citación.");
  });

  it("opens the creation dialog without explanatory text under the title", () => {
    const form = renderToStaticMarkup(createElement(PlantillaCreateDialog, {
      open: true,
      pending: false,
      onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    expect(form).toContain(">Nueva plantilla</h2>");
    expect(form).not.toContain('aria-describedby=');
    expect(form).not.toContain("Elegí nombre y revisá los textos del PDF.");
  });

  it("does not display existing descriptions in the list", () => {
    const list = renderToStaticMarkup(createElement(PlantillasView, { canWrite: true }));
    expect(list).toContain(item.nombre);
    expect(list).not.toContain(item.descripcion);
  });

  it("keeps the list compact and displays the full saved copy in a read-only dialog", async () => {
    const list = renderToStaticMarkup(createElement(PlantillasView, { canWrite: false }));
    expect(list).toContain(">Textos</th>");
    expect(list).toContain('<button type="button" class="plantilla-textos-trigger" aria-haspopup="dialog">Ver textos</button>');
    expect(list).not.toContain("Título configurado");
    expect(list).not.toContain("Resumen de la invitación");
    expect(list).not.toContain('role="dialog"');

    const { PlantillaTextosDialog } = await import(
      "@/app/admin/(panel)/plantillas/plantilla-textos-dialog"
    );
    const detail = renderToStaticMarkup(
      createElement(PlantillaTextosDialog, {
        plantillaId: item.id,
        nombre: item.nombre,
        load: async () => { throw new Error("The mocked query provides the detail"); },
        onClose: vi.fn(),
      }),
    );
    expect(detail).toContain('role="dialog"');
    expect(detail).toContain(`>${item.nombre}</h2>`);
    expect(detail).toContain("Solo lectura");
    expect(detail).toMatch(/<h3[^>]*>Datos del PDF<\/h3>[\s\S]*<h3[^>]*>Invitación<\/h3>[\s\S]*<h3[^>]*>Temas y cierre<\/h3>/);
    expect(detail).toContain("Título configurado");
    expect(detail).toContain("Estudiante:");
    expect(detail).toContain("Curso:");
    expect(detail).toContain(invitation);
    expect(detail).toContain(", para conversar sobre:");
    expect(detail).toContain("RENDIMIENTO");
    expect(detail).toContain("COMPORTAMIENTO");
    expect(detail).toMatch(/<ul[^>]*><li>RENDIMIENTO<\/li><li>COMPORTAMIENTO<\/li><li>OTROS<\/li><\/ul>/);
    expect(detail).toContain("Cierre configurado");
    expect(detail).not.toMatch(/<(form|input|textarea|select)\b/);
  });

  it("omits the format column from the list", () => {
    const list = renderToStaticMarkup(createElement(PlantillasView, { canWrite: false }));
    expect(list).not.toContain(">Formato</th>");
    expect(list).not.toContain('data-label="Formato"');
  });

  it("shows the creation date without creator or editor details in the list", () => {
    const list = renderToStaticMarkup(createElement(PlantillasView, { canWrite: false }));
    expect(list).toContain(">Fecha de creación</th>");
    expect(list).toContain("31 dic 2025, 20:00 (Bolivia)");
    expect(list).not.toContain("Creó:");
    expect(list).not.toContain(item.usuarioCreacionNombre);
    expect(list).not.toContain("Sin modificaciones");
  });

  it("keeps the full template editor as a separate action", () => {
    const list = renderToStaticMarkup(createElement(PlantillasView, { canWrite: true }));
    expect(list).toContain(">Ver / editar</button>");
  });
});
