import { EstadoRegistro, type Usuario } from "@prisma/client";

import type { Administrator } from "@/lib/admin-api";

/** Compatibilidad con el panel existente (Administrator DTO). */
export function serializeUsuario(usuario: Usuario): Administrator {
  return {
    id: usuario.id,
    email: usuario.email,
    name: usuario.nombre,
    role:
      usuario.rol === "super_admin" || usuario.rol === "admin" || usuario.rol === "auditor"
        ? usuario.rol
        : "admin",
    status: usuario.estado === EstadoRegistro.ACTIVO ? "active" : "suspended",
    createdAt: usuario.creadoEn.toISOString(),
    updatedAt: usuario.actualizadoEn.toISOString(),
  };
}
