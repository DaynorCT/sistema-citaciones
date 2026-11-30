export const USUARIO_ROLES = ["super_admin", "admin", "auditor"] as const;
export type UsuarioRol = (typeof USUARIO_ROLES)[number];

export const CITACIONES_PERMISSIONS = [
  "plantillas:read",
  "plantillas:write",
  "generaciones:read",
  "generaciones:write",
  "configuracion:read",
  "configuracion:write",
  "dashboard:read",
] as const;

export type CitacionesPermission = (typeof CITACIONES_PERMISSIONS)[number];

const READ: readonly CitacionesPermission[] = [
  "plantillas:read",
  "generaciones:read",
  "configuracion:read",
  "dashboard:read",
];

const WRITE: readonly CitacionesPermission[] = [
  "plantillas:write",
  "generaciones:write",
  "configuracion:write",
];

export const ROLE_PERMISSIONS: Readonly<
  Record<UsuarioRol, readonly CitacionesPermission[]>
> = {
  super_admin: CITACIONES_PERMISSIONS,
  admin: [...READ, ...WRITE],
  auditor: READ,
};

export function isUsuarioRol(value: unknown): value is UsuarioRol {
  return (
    typeof value === "string" &&
    (USUARIO_ROLES as readonly string[]).includes(value)
  );
}

export function permissionsForRol(rol: UsuarioRol): readonly CitacionesPermission[] {
  return ROLE_PERMISSIONS[rol];
}
