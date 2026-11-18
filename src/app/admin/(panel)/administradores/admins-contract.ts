import type { AdminRoleName } from "@/lib/admin-api";

export const ADMIN_ROLE_OPTIONS: readonly {
  value: AdminRoleName;
  label: string;
}[] = [
  { value: "super_admin", label: "Super administrador" },
  { value: "admin", label: "Administración" },
  { value: "auditor", label: "Auditoría" },
];

export interface AdministratorFormValues {
  email: string;
  name: string;
  role: AdminRoleName;
  password?: string;
}

export type AdministratorFormResult =
  | { ok: true; value: AdministratorFormValues }
  | { ok: false; error: string };

export function parseAdministratorForm(
  values: Record<string, string | undefined>,
  mode: "create" | "edit",
): AdministratorFormResult {
  const email = (values.email ?? "").trim().toLowerCase();
  const name = (values.name ?? "").trim();
  const role = (values.role ?? "admin") as AdminRoleName;
  const password = values.password ?? "";

  if (mode === "create") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return { ok: false, error: "Ingresa un correo electrónico válido." };
    }
  }
  if (!name || name.length > 200) {
    return { ok: false, error: "Ingresa un nombre de hasta 200 caracteres." };
  }
  if (!ADMIN_ROLE_OPTIONS.some((option) => option.value === role)) {
    return { ok: false, error: "El rol seleccionado no es válido." };
  }
  if (mode === "create" && password.length < 12) {
    return { ok: false, error: "La contraseña debe tener al menos 12 caracteres." };
  }
  if (password && password.length > 1_024) {
    return { ok: false, error: "La contraseña es demasiado larga." };
  }
  return {
    ok: true,
    value: {
      email,
      name,
      role,
      ...(password ? { password } : {}),
    },
  };
}
