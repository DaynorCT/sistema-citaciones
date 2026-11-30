import { headers } from "next/headers";

import {
  isUsuarioRol,
  permissionsForRol,
} from "@/citaciones/roles";
import {
  SESSION_SECRET_ENV_VAR,
  readSessionCookieHeader,
} from "@/citaciones/session";
import { UsuarioSessionService } from "@/citaciones/usuario-session-service";
import { serializeUsuario } from "@/citaciones/usuario-serializer";
import type { SessionResult } from "@/lib/admin-api";

function resolveSessionSecret(): string | undefined {
  return (
    process.env[SESSION_SECRET_ENV_VAR]?.trim() ??
    process.env.SIDN_ADMIN_SESSION_SECRET?.trim()
  );
}

/**
 * Resolves the user session for panel server components (Prisma / citaciones.db).
 */
export async function resolveServerSession(): Promise<SessionResult | null> {
  const headerStore = await headers();
  return await resolveSessionFromCookie(headerStore.get("cookie"), {
    sessionSecret: resolveSessionSecret(),
  });
}

export async function resolveSessionFromCookie(
  cookieHeader: string | null | undefined,
  dependencies: {
    sessionSecret: string | undefined;
  },
): Promise<SessionResult | null> {
  const token = readSessionCookieHeader(cookieHeader);
  if (!token) return null;

  const sessionSecret = dependencies.sessionSecret?.trim();
  if (!sessionSecret) return null;

  try {
    const sessions = new UsuarioSessionService(sessionSecret);
    const resolution = await sessions.resolve(token);
    if (!resolution.ok) return null;

    const { usuario, session } = resolution;
    if (!isUsuarioRol(usuario.rol)) return null;

    return {
      administrator: serializeUsuario(usuario),
      permissions: [...permissionsForRol(usuario.rol)],
      session: {
        id: session.id,
        expiresAt: session.expiraEn.toISOString(),
      },
    };
  } catch {
    return null;
  }
}
