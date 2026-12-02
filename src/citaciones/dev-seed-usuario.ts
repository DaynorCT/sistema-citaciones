import argon2 from "argon2";
import { EstadoRegistro } from "@prisma/client";

import { verifyPassword } from "@/auth/password";
import { prisma } from "@/lib/prisma";

/** Credenciales de desarrollo (solo seed; no usar en producción). */
export const DEV_SEED_EMAIL = "admin@gmail.com";
export const DEV_SEED_NOMBRE = "Admin";
export const DEV_SEED_PASSWORD = "admin123";

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/**
 * Crea el usuario admin por defecto si la tabla está vacía.
 * La contraseña corta se permite solo en este seed de desarrollo.
 */
async function hashDevPassword(): Promise<string> {
  return argon2.hash(DEV_SEED_PASSWORD, ARGON2_OPTIONS);
}

/** Crea el usuario dev si la tabla está vacía. */
export async function seedDefaultUsuarioIfEmpty(): Promise<boolean> {
  const count = await prisma.usuario.count();
  if (count > 0) return false;

  const hashContrasena = await hashDevPassword();

  await prisma.usuario.create({
    data: {
      email: DEV_SEED_EMAIL,
      nombre: DEV_SEED_NOMBRE,
      hashContrasena,
      rol: "super_admin",
      estado: EstadoRegistro.ACTIVO,
    },
  });

  return true;
}

/**
 * Garantiza admin@gmail.com / admin123 en desarrollo (crea o actualiza contraseña).
 */
export async function ensureDevSeedUsuario(): Promise<"created" | "updated" | "unchanged"> {
  const hashContrasena = await hashDevPassword();
  const existing = await prisma.usuario.findUnique({
    where: { email: DEV_SEED_EMAIL },
  });

  if (!existing) {
    await prisma.usuario.create({
      data: {
        email: DEV_SEED_EMAIL,
        nombre: DEV_SEED_NOMBRE,
        hashContrasena,
        rol: "super_admin",
        estado: EstadoRegistro.ACTIVO,
      },
    });
    return "created";
  }

  const passwordOk = await verifyPassword(
    existing.hashContrasena,
    DEV_SEED_PASSWORD,
  );
  const roleOk = existing.rol === "super_admin" && existing.estado === EstadoRegistro.ACTIVO;
  if (passwordOk && roleOk) {
    return "unchanged";
  }

  await prisma.usuario.update({
    where: { id: existing.id },
    data: {
      hashContrasena,
      rol: "super_admin",
      estado: EstadoRegistro.ACTIVO,
    },
  });
  return "updated";
}
