import { describe, expect, it } from "vitest";

import {
  buildCitacionAulaAbiertaBlock,
  buildGeneracionPdfDefinition,
} from "@/citaciones/citacion-pdfmake-aula-abierta";

const fila = (nombre: string) => ({
  nombre,
  referencia: "1° A",
  institucion_nombre: "U.E. Ejemplo",
  fecha_reunion: "lunes 23",
  hora_reunion: "16:00",
});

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

  it("encadena citaciones en un flujo continuo sin saltos forzados", () => {
    const def = buildGeneracionPdfDefinition([fila("A"), fila("B")]);
    const serialized = JSON.stringify(def.content);
    expect(serialized).not.toContain("pageBreak");
    expect(serialized).toContain("dash");
  });

  it("no parte una citación: cada bloque es indivisible", () => {
    const def = buildGeneracionPdfDefinition([fila("A"), fila("B")]);
    const unbreakables =
      JSON.stringify(def.content).split('"unbreakable":true').length - 1;
    expect(unbreakables).toBeGreaterThanOrEqual(2);
  });

  it("incluye marca de agua por citación, no por página", () => {
    const def = buildGeneracionPdfDefinition(
      [fila("A"), fila("B")],
      "data:image/jpeg;base64,abc",
    );
    const serialized = JSON.stringify(def);
    expect(def.background).toBeUndefined();
    expect(serialized.split("data:image/jpeg;base64,abc").length - 1).toBe(2);
  });

  it("pone una entrada por destinatario en el flujo", () => {
    const muchas = Array.from({ length: 12 }, (_, i) => fila(`Alumno ${i + 1}`));
    const def = buildGeneracionPdfDefinition(
      muchas,
      "data:image/jpeg;base64,x",
    );
    expect(Array.isArray(def.content) ? def.content.length : 0).toBe(12);
  });
});