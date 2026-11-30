import type { SesionUsuario, Usuario } from "@prisma/client";

import { adminError } from "@/http/errors";

import {
  isUsuarioRol,
  permissionsForRol,
  type CitacionesPermission,
  type UsuarioRol,
} from "./roles";
import { readSessionCookie } from "./session";
import type { CitacionesRuntime } from "./runtime";
import { UsuarioSessionService } from "./usuario-session-service";

export interface AuthenticatedUsuario {
  usuario: Usuario;
  session: SesionUsuario;
  rol: UsuarioRol;
  permissions: readonly CitacionesPermission[];
}

export async function requireUsuarioSession(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<AuthenticatedUsuario> {
  const token = readSessionCookie(request);
  if (!token) throw adminError("UNAUTHENTICATED");

  const sessions = new UsuarioSessionService(runtime.sessionSecret, runtime.now);
  const resolution = await sessions.resolve(token);

  if (!resolution.ok) {
    if (resolution.reason === "usuario_inactivo") {
      throw adminError("ACCOUNT_SUSPENDED");
    }
    if (resolution.reason === "expired") {
      throw adminError("SESSION_EXPIRED");
    }
    throw adminError("UNAUTHENTICATED");
  }

  const rol = resolution.usuario.rol;
  if (!isUsuarioRol(rol)) throw adminError("FORBIDDEN");

  return {
    usuario: resolution.usuario,
    session: resolution.session,
    rol,
    permissions: permissionsForRol(rol),
  };
}

export function requireCitacionesPermission(
  auth: AuthenticatedUsuario,
  permission: CitacionesPermission,
): void {
  if (!auth.permissions.includes(permission)) {
    throw adminError("FORBIDDEN");
  }
}

export function requireCitacionesWrite(auth: AuthenticatedUsuario): void {
  if (auth.rol !== "super_admin" && auth.rol !== "admin") {
    throw adminError("FORBIDDEN");
  }
}
