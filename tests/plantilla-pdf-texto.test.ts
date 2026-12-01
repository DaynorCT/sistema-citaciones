import { describe, expect, it } from "vitest";

import { plantillaPdfATrozoTexto } from "@/citaciones/plantilla-pdf-texto";

describe("plantilla-pdf-texto", () => {
  it("sustituye variables y respeta negritas", () => {
    const trozos = plantillaPdfATrozoTexto(
      "Hola **{{nombre}}** en **{{lugar}}**",
      { nombre: "Ana", lugar: "El Alto" },
    );
    expect(JSON.stringify(trozos)).toContain("Ana");
    expect(JSON.stringify(trozos)).toContain('"bold":true');
  });
});