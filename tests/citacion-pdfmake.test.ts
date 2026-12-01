import { describe, expect, it } from "vitest";

import {
  buildCitacionAulaAbiertaPageContent,
  buildGeneracionPdfDefinition,
} from "@/citaciones/citacion-pdfmake-aula-abierta";

describe("citacion-pdfmake", () => {
  it("incluye temas solo cuando están activos", () => {
    const content = buildCitacionAulaAbiertaPageContent({
      nombre: "Juan",
      referencia: "1° A",
      tema_rendimiento: "1",
    });
    const serialized = JSON.stringify(content);
    expect(serialized).toContain("Rendimiento académico");
    expect(serialized).not.toContain("Comportamiento");
  });

  it("genera una página por destinatario", () => {
    const def = buildGeneracionPdfDefinition([
      { nombre: "A", referencia: "1" },
      { nombre: "B", referencia: "2" },
    ]);
    const breaks = JSON.stringify(def.content).split("pageBreak").length - 1;
    expect(breaks).toBe(1);
  });
});
