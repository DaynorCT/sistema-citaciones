import { describe, expect, it } from "vitest";

import {
  CITACIONES_PERMISSIONS,
  isUsuarioRol,
  permissionsForRol,
} from "@/citaciones/roles";

describe("citaciones permission matrix", () => {
  it("gives write capabilities to super_admin and admin", () => {
    expect(permissionsForRol("super_admin")).toContain("generaciones:write");
    expect(permissionsForRol("admin")).toContain("plantillas:write");
  });

  it("keeps auditor read-only", () => {
    const perms = permissionsForRol("auditor");
    expect(perms).toContain("generaciones:read");
    expect(perms).not.toContain("generaciones:write");
  });

  it("rejects unknown roles", () => {
    expect(isUsuarioRol("super_admin")).toBe(true);
    expect(isUsuarioRol("admin")).toBe(true);
    expect(isUsuarioRol("auditor")).toBe(true);
    expect(isUsuarioRol("root")).toBe(false);
    expect(CITACIONES_PERMISSIONS.length).toBeGreaterThan(0);
  });
});
