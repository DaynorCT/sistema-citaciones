import { describe, expect, it } from "vitest";

import { CITACIONES_NAV_ITEMS } from "@/lib/citaciones-ui";
import { visibleNavItems } from "@/lib/admin-ui";

describe("citaciones-ui", () => {
  it("expone las cinco secciones del menú", () => {
    expect(CITACIONES_NAV_ITEMS.map((i) => i.href)).toEqual([
      "/admin",
      "/admin/nueva-citacion",
      "/admin/historial",
      "/admin/plantillas",
      "/admin/configuracion",
    ]);
  });

  it("visibleNavItems delega al menú de citaciones", () => {
    expect(visibleNavItems("admin")).toHaveLength(5);
  });
});
