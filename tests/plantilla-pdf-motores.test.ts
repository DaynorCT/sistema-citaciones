import { describe, expect, it } from "vitest";

import { motorPdfDesdeProyecto } from "@/citaciones/plantilla-pdf-motores";
import { proyectoGrapesAulaAbierta } from "@/citaciones/plantilla-aula-abierta-kit";

describe("plantilla-pdf-motores", () => {
  it("lee motor aula_abierta desde proyecto_grapes", () => {
    expect(motorPdfDesdeProyecto(proyectoGrapesAulaAbierta())).toBe(
      "aula_abierta",
    );
    expect(motorPdfDesdeProyecto("{}")).toBe("aula_abierta");
  });
});