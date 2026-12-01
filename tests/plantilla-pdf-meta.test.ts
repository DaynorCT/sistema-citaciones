import { describe, expect, it } from "vitest";

import { PLANTILLA_AULA_ABIERTA_PDF } from "@/citaciones/plantilla-aula-abierta-kit";
import {
  contextoPdfDesdePlantilla,
  mergePdfEnProyectoGrapes,
} from "@/citaciones/plantilla-pdf-meta";

describe("plantilla-pdf-meta", () => {
  it("lee título y cierre desde proyectoGrapes de la plantilla", () => {
    const proyecto = JSON.stringify({ pdf: PLANTILLA_AULA_ABIERTA_PDF });
    expect(contextoPdfDesdePlantilla(proyecto)).toMatchObject({
      motor: "aula_abierta",
      citacion_titulo: "CITACIÓN AULA ABIERTA",
      texto_cierre: "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA",
      etiqueta_nombre: "Estudiante:",
    });
  });

  it("fusiona campos pdf en proyectoGrapes", () => {
    const merged = mergePdfEnProyectoGrapes("{}", {
      citacion_titulo: "Nuevo título",
    });
    expect(JSON.parse(merged).pdf.citacion_titulo).toBe("Nuevo título");
  });
});