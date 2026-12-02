import { EstadoRegistro } from "@prisma/client";

import { assertPasswordIsAcceptable, hashPassword } from "@/auth/password";
import { prisma } from "@/lib/prisma";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 200;

export interface BootstrapUsuarioInput {
  email: string;
  nombre: string;
  password: string;
}

export function readBootstrapUsuarioInput(
  env: Readonly<Record<string, string | undefined>> = process.env,
): BootstrapUsuarioInput {
  const email = env.ADMIN_EMAIL?.trim() ?? "";
  const nombre = env.ADMIN_NAME?.trim() ?? "";
  const password = env.ADMIN_PASSWORD ?? "";

  if (!email) throw new Error("ADMIN_EMAIL is required.");
  if (!nombre) throw new Error("ADMIN_NAME is required.");
  if (!password) throw new Error("ADMIN_PASSWORD is required.");

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }
  if (nombre.length > MAX_NAME_LENGTH || nombre.length < 1) {
    throw new Error(
      `ADMIN_NAME must contain 1 to ${MAX_NAME_LENGTH} characters.`,
    );
  }

  assertPasswordIsAcceptable(password);
  return { email, nombre, password };
}

export async function bootstrapUsuario(
  input: BootstrapUsuarioInput,
): Promise<{ id: string; email: string; nombre: string }> {
  const email = input.email.trim().toLowerCase();
  const nombre = input.nombre.trim();

  const existing = await prisma.usuario.findUnique({ where: { email } });
  if (existing) {
    throw new Error(`Usuario ${email} already exists.`);
  }

  const hashContrasena = await hashPassword(input.password);

  const usuario = await prisma.usuario.create({
    data: {
      email,
      nombre,
      hashContrasena,
      rol: "super_admin",
      estado: EstadoRegistro.ACTIVO,
    },
  });

  return { id: usuario.id, email: usuario.email, nombre: usuario.nombre };
}
