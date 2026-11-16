/**
 * Administrator roles and the server-side permission matrix.
 *
 * The matrix is the single source of truth for the admin API: handlers ask
 * for a capability, never for a role name, so a new role can be added
 * without touching the route handlers.
 */

export const ADMIN_ROLES = ["super_admin", "admin", "auditor"] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_PERMISSIONS = [
  "teachers:read",
  "teachers:write",
  "licenses:read",
  "licenses:write",
  "codes:read",
  "codes:write",
  "activations:read",
  "activations:write",
  "audit:read",
  "dashboard:read",
  "administrators:read",
  "administrators:write",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const READ_PERMISSIONS = [
  "teachers:read",
  "licenses:read",
  "codes:read",
  "activations:read",
  "audit:read",
  "dashboard:read",
] as const satisfies readonly AdminPermission[];

const MANAGEMENT_PERMISSIONS = [
  "teachers:write",
  "licenses:write",
  "codes:write",
  "activations:write",
] as const satisfies readonly AdminPermission[];

/**
 * - `super_admin`: every capability, including administrator management.
 * - `admin`: teachers, licenses, codes and devices. No administrator access.
 * - `auditor`: read-only access to the operational data.
 */
export const ROLE_PERMISSIONS: Readonly<
  Record<AdminRole, readonly AdminPermission[]>
> = {
  super_admin: ADMIN_PERMISSIONS,
  admin: [...READ_PERMISSIONS, ...MANAGEMENT_PERMISSIONS],
  auditor: READ_PERMISSIONS,
};

export function isAdminRole(value: unknown): value is AdminRole {
  return (
    typeof value === "string" &&
    (ADMIN_ROLES as readonly string[]).includes(value)
  );
}

export function permissionsForRole(
  role: AdminRole,
): readonly AdminPermission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(
  role: AdminRole,
  permission: AdminPermission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
