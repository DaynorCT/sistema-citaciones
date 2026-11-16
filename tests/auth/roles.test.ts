import { describe, expect, it } from "vitest";

import {
  ADMIN_PERMISSIONS,
  hasPermission,
  isAdminRole,
  permissionsForRole,
  ROLE_PERMISSIONS,
} from "@/auth/roles";

describe("administrator permission matrix", () => {
  it("gives every capability to the super administrator", () => {
    expect(permissionsForRole("super_admin")).toEqual(ADMIN_PERMISSIONS);
    expect(hasPermission("super_admin", "administrators:write")).toBe(true);
    expect(hasPermission("super_admin", "codes:write")).toBe(true);
  });

  it("lets the administrator manage the licensing data but not the administrators", () => {
    expect(hasPermission("admin", "teachers:write")).toBe(true);
    expect(hasPermission("admin", "licenses:write")).toBe(true);
    expect(hasPermission("admin", "codes:write")).toBe(true);
    expect(hasPermission("admin", "activations:write")).toBe(true);
    expect(hasPermission("admin", "dashboard:read")).toBe(true);

    expect(hasPermission("admin", "administrators:read")).toBe(false);
    expect(hasPermission("admin", "administrators:write")).toBe(false);
  });

  it("keeps the auditor read-only", () => {
    expect(hasPermission("auditor", "teachers:read")).toBe(true);
    expect(hasPermission("auditor", "licenses:read")).toBe(true);
    expect(hasPermission("auditor", "codes:read")).toBe(true);
    expect(hasPermission("auditor", "activations:read")).toBe(true);
    expect(hasPermission("auditor", "audit:read")).toBe(true);
    expect(hasPermission("auditor", "dashboard:read")).toBe(true);

    for (const permission of ADMIN_PERMISSIONS) {
      if (permission.endsWith(":write")) {
        expect(hasPermission("auditor", permission)).toBe(false);
      }
    }
  });

  it("rejects unknown roles", () => {
    expect(isAdminRole("super_admin")).toBe(true);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("auditor")).toBe(true);
    expect(isAdminRole("root")).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([
      "admin",
      "auditor",
      "super_admin",
    ]);
  });
});
