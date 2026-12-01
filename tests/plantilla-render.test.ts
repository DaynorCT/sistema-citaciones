import { describe, expect, it } from "vitest";

import { renderPlantillaHtml } from "@/citaciones/plantilla-render";

describe("plantilla-render", () => {
  it("sustituye variables y escapa HTML", () => {
    const html = "<p>Hola {{nombre}} &lt;{{x}}</p>";
    const out = renderPlantillaHtml(html, { nombre: "Ana", x: "script" });
    expect(out).toContain("Ana");
    expect(out).toContain("&lt;script");
  });

  it("oculta bloques if cuando el valor es falso", () => {
    const html = "{{#if tema}}<li>Tema</li>{{/if}}<li>Base</li>";
    expect(renderPlantillaHtml(html, { tema: "" })).toBe("<li>Base</li>");
    expect(renderPlantillaHtml(html, { tema: "1" })).toBe(
      "<li>Tema</li><li>Base</li>",
    );
  });
});
