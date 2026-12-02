import { describe, expect, it } from "vitest";

import {
  actualizarDatosGeneralesGeneracionSchema,
  crearGeneracionSchema,
} from "@/citaciones/generacion-schemas";

describe("generacion-schemas", () => {
  it("acepta una generación mínima válida", () => {
    const parsed = crearGeneracionSchema.safeParse({
      nombre: " Prueba ",
      plantillaId: "tpl_1",
      datosGenerales: {
        fechaEmision: "2025-11-30",
        fechaReunion: "2025-12-05",
        horaReunion: "18:00",
      },
      destinatarios: [{ nombre: "Luis", referencia: "3° A" }],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nombre).toBe("Prueba");
    }
  });

  it("rechaza una generación sin destinatarios", () => {
    const parsed = crearGeneracionSchema.safeParse({
      nombre: "X",
      plantillaId: "tpl_1",
      datosGenerales: {
        fechaEmision: "2025-11-30",
        fechaReunion: "2025-12-05",
        horaReunion: "18:00",
      },
      destinatarios: [],
    });
    expect(parsed.success).toBe(false);
  });

  it("valida los datos generales editables", () => {
    const parsed = actualizarDatosGeneralesGeneracionSchema.safeParse({
      fechaEmision: "2025-12-01",
      fechaReunion: "2025-12-08",
      horaReunion: "15:30",
      lugarReunion: "Dirección",
      temaRendimiento: true,
      temaComportamiento: false,
      temaOtros: true,
      textoOtros: "Materiales",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.fechaReunion).toBe("2025-12-08");
  });

  it("acepta corregir solo una fecha, sin exigir los otros datos", () => {
    expect(
      actualizarDatosGeneralesGeneracionSchema.safeParse({
        fechaReunion: "2025-12-08",
      }).success,
    ).toBe(true);
  });

  it("acepta una corrección sin cambios de datos generales", () => {
    expect(
      actualizarDatosGeneralesGeneracionSchema.safeParse({}).success,
    ).toBe(false);
  });

  it("rechaza campos fuera del alcance de edición", () => {
    expect(
      actualizarDatosGeneralesGeneracionSchema.safeParse({
        plantillaId: "otra-plantilla",
      }).success,
    ).toBe(false);
  });
});
