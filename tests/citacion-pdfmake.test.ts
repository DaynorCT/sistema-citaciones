import { describe, expect, it } from "vitest";

import { renderGeneracionPdfBuffer } from "@/citaciones/citacion-pdfmake";
import {
  buildCitacionAulaAbiertaBlock,
  buildGeneracionPdfDefinition,
  formatearFechaEmisionLarga,
  formatearFechaReunionCitacion,
  formatearHoraReunionBolivia,
} from "@/citaciones/citacion-pdfmake-aula-abierta";

const fila = (nombre: string) => ({
  nombre,
  referencia: "1° A",
  institucion_nombre: "U.E. Ejemplo",
  fecha_reunion: "lunes 23",
  hora_reunion: "16:00",
});

describe("citacion-pdfmake", () => {
  it("formatea hora reunión en 24 h (Bolivia)", () => {
    expect(formatearHoraReunionBolivia("16:00")).toBe("16:00");
    expect(formatearHoraReunionBolivia("16:00:00")).toBe("16:00");
    expect(formatearHoraReunionBolivia("4:30 p.m.")).toBe("16:30");
  });

  it("formatea fecha de emisión y reunión en español", () => {
    expect(formatearFechaEmisionLarga("2026-11-20")).toBe(
      "20 de noviembre de 2026",
    );
    expect(formatearFechaReunionCitacion("2026-11-23")).toContain("NOVIEMBRE");
    expect(formatearFechaReunionCitacion("2026-11-23")).toContain("23");
  });

  it("muestra casillas RENDIMIENTO / COMPORTAMIENTO / OTROS", () => {
    const content = buildCitacionAulaAbiertaBlock({
      nombre: "Juan Pérez",
      referencia: "1° A",
      institucion_nombre: "U.E. Ejemplo",
      institucion_ciudad: "El Alto",
      fecha_emision: "2026-11-20",
      fecha_reunion: "2026-11-23",
      hora_reunion: "16:00",
      tema_rendimiento: "1",
    });
    const serialized = JSON.stringify(content);
    expect(serialized).toContain("RENDIMIENTO");
    expect(serialized).toContain('"type":"rect"');
    expect(serialized).toContain('"type":"line"');
    expect(serialized).toContain('"text":"RENDIMIENTO"');
    expect(serialized).toContain('"text":"COMPORTAMIENTO"');
    expect(serialized).toContain('"text":"OTROS"');
    expect(serialized).toContain("Estudiante:");
    expect(serialized).not.toContain("Curso:");
    expect(serialized).toContain('"text":{"text":"1° A","bold":true}');
    expect(serialized).toContain("jornada de aula abierta");
    expect(serialized).toContain("para conversar sobre:");
    expect(serialized).toContain("JUAN PÉREZ");
    expect(serialized).toContain("El Alto, 20 de noviembre de 2026");
  });

  it("deja que las citaciones ocupen el espacio disponible sin cantidad fija por hoja", () => {
    const def = buildGeneracionPdfDefinition(
      Array.from({ length: 12 }, (_, i) => fila(`Alumno ${i + 1}`)),
      "data:image/jpeg;base64,abc",
    );
    const blocks = def.content as unknown as Record<string, unknown>[];
    expect(def.pageMargins).toEqual([36, 0, 36, 22]);
    expect(blocks).toHaveLength(12);
    expect(blocks.every((block) => block.pageBreak === undefined)).toBe(true);
    expect(blocks.every((block) => block.unbreakable === true)).toBe(true);
    expect(JSON.stringify(def.content)).toContain("dash");
  });

  it("no parte una citación: cada bloque es indivisible", () => {
    const def = buildGeneracionPdfDefinition([fila("A"), fila("B")]);
    const unbreakables =
      JSON.stringify(def.content).split('"unbreakable":true').length - 1;
    expect(unbreakables).toBeGreaterThanOrEqual(2);
  });

  it("genera un PDF válido con marcas vectoriales de casilla", async () => {
    const pdf = await renderGeneracionPdfBuffer([
      {
        ...fila("A"),
        tema_rendimiento: "1",
        tema_comportamiento: "",
        tema_otros: "1",
      },
    ]);
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(500);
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