import { describe, expect, it } from "vitest";

import {
  ADMIN_ROLE_OPTIONS,
  parseAdministratorForm,
} from "@/app/admin/(panel)/administradores/admins-contract";

describe("administrator panel contract", () => {
  it("offers the three supported roles", () => {
    expect(ADMIN_ROLE_OPTIONS.map((option) => option.value)).toEqual([
      "super_admin", "admin", "auditor",
    ]);
  });

  it("validates and normalizes creation data", () => {
    const result = parseAdministratorForm({
      email: " ADMIN@example.com ",
      name: " Admin ",
      role: "admin",
      password: "long-enough-password",
    }, "create");
    expect(result).toEqual({ ok: true, value: {
      email: "admin@example.com",
      name: "Admin",
      role: "admin",
      password: "long-enough-password",
    } });
  });

  it("requires a strong password only when creating", () => {
    expect(parseAdministratorForm({ email: "a@b.com", name: "A", role: "admin", password: "short" }, "create")).toEqual({
      ok: false,
      error: "La contraseña debe tener al menos 12 caracteres.",
    });
    expect(parseAdministratorForm({ email: "a@b.com", name: "A", role: "admin" }, "edit").ok).toBe(true);
    expect(parseAdministratorForm({ name: "A", role: "admin" }, "edit").ok).toBe(true);
  });
});
