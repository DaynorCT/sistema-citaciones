import { describe, expect, it } from "vitest";

import {
  buildCitacionAulaAbiertaBlock,
  buildGeneracionPdfDefinition,
} from "@/citaciones/citacion-pdfmake-aula-abierta";

describe("citacion-pdfmake", () => {
  it("muestra casillas RENDIMIENTO / COMPORTAMIENTO / OTROS", () => {
    const content = buildCitacionAulaAbiertaBlock({
      nombre: "Juan Pérez",
      referencia: "1° A",
      institucion_nombre: "U.E. Ejemplo",
      fecha_reunion: "lunes 23 de noviembre",
      hora_reunion: "16:00",
      tema_rendimiento: "1",
    });
    const serialized = JSON.stringify(content);
    expect(serialized).toContain("RENDIMIENTO");
    expect(serialized).toContain("[X]");
    expect(serialized).toContain("COMPORTAMIENTO");
    expect(serialized).toContain("Estudiante:");
    expect(serialized).toContain("JUAN PÉREZ");
  });

  it("agrupa varias citaciones en la misma hoja física", () => {
    const def = buildGeneracionPdfDefinition(
      [
        { nombre: "A", referencia: "1" },
        { nombre: "B", referencia: "2" },
      ],
      undefined,
      2,
    );
    const breaks = JSON.stringify(def.content).split("pageBreak").length - 1;
    expect(breaks).toBe(0);
    expect(JSON.stringify(def.content)).toContain("dash");
  });

  it("crea una hoja nueva cuando excede citacionesPorPagina", () => {
    const def = buildGeneracionPdfDefinition(
      [
        { nombre: "A", referencia: "1" },
        { nombre: "B", referencia: "2" },
        { nombre: "C", referencia: "3" },
      ],
      undefined,
      2,
    );
    const breaks = JSON.stringify(def.content).split("pageBreak").length - 1;
    expect(breaks).toBe(1);
  });
});