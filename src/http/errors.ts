import { DomainError } from "@/licensing/errors";

export const ADMIN_ERROR_CODES = [
  "VALIDATION_ERROR",
  "INVALID_CREDENTIALS",
  "UNAUTHENTICATED",
  "SESSION_EXPIRED",
  "FORBIDDEN",
  "ACCOUNT_SUSPENDED",
  "CROSS_SITE_REQUEST",
  "CONFIRMATION_REQUIRED",
  "NOT_FOUND",
  "TEACHER_NOT_FOUND",
  "LICENSE_NOT_FOUND",
  "ACTIVATION_CODE_NOT_FOUND",
  "ACTIVATION_NOT_FOUND",
  "ADMINISTRATOR_NOT_FOUND",
  "INVALID_TEACHER",
  "INVALID_LICENSE",
  "INVALID_LICENSE_POLICY",
  "INVALID_LICENSE_EXTENSION",
  "INVALID_CODE_EXPIRY",
  "LICENSE_REVOKED",
  "INVALID_LICENSE_TRANSITION",
  "INVALID_CODE_TRANSITION",
  "INVALID_ACTIVATION_TRANSITION",
  "CONFLICT",
  "CANNOT_MODIFY_SELF",
  "LAST_SUPER_ADMIN",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
] as const;

export type AdminErrorCode = (typeof ADMIN_ERROR_CODES)[number];

/** Stable HTTP status for every machine code of the admin API. */
const ERROR_STATUS: Readonly<Record<AdminErrorCode, number>> = {
  VALIDATION_ERROR: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  SESSION_EXPIRED: 401,
  FORBIDDEN: 403,
  ACCOUNT_SUSPENDED: 403,
  CROSS_SITE_REQUEST: 403,
  CONFIRMATION_REQUIRED: 400,
  NOT_FOUND: 404,
  TEACHER_NOT_FOUND: 404,
  LICENSE_NOT_FOUND: 404,
  ACTIVATION_CODE_NOT_FOUND: 404,
  ACTIVATION_NOT_FOUND: 404,
  ADMINISTRATOR_NOT_FOUND: 404,
  INVALID_TEACHER: 400,
  INVALID_LICENSE: 400,
  INVALID_LICENSE_POLICY: 400,
  INVALID_LICENSE_EXTENSION: 400,
  INVALID_CODE_EXPIRY: 400,
  LICENSE_REVOKED: 409,
  INVALID_LICENSE_TRANSITION: 409,
  INVALID_CODE_TRANSITION: 409,
  INVALID_ACTIVATION_TRANSITION: 409,
  CONFLICT: 409,
  CANNOT_MODIFY_SELF: 409,
  LAST_SUPER_ADMIN: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/** Safe human messages. They never contain internal details. */
const ERROR_MESSAGE: Readonly<Record<AdminErrorCode, string>> = {
  VALIDATION_ERROR: "La solicitud contiene datos inválidos.",
  INVALID_CREDENTIALS: "Las credenciales proporcionadas no son válidas.",
  UNAUTHENTICATED: "Se requiere una sesión de administrador activa.",
  SESSION_EXPIRED: "La sesión expiró. Inicia sesión nuevamente.",
  FORBIDDEN: "No tienes permisos para realizar esta operación.",
  ACCOUNT_SUSPENDED: "Esta cuenta de administrador está suspendida.",
  CROSS_SITE_REQUEST: "La solicitud fue rechazada por su origen.",
  CONFIRMATION_REQUIRED: "Esta operación requiere confirmación explícita.",
  NOT_FOUND: "El recurso solicitado no existe.",
  TEACHER_NOT_FOUND: "El docente no existe.",
  LICENSE_NOT_FOUND: "La licencia no existe.",
  ACTIVATION_CODE_NOT_FOUND: "El código de activación no existe.",
  ACTIVATION_NOT_FOUND: "La activación no existe.",
  ADMINISTRATOR_NOT_FOUND: "El administrador no existe.",
  INVALID_TEACHER: "Los datos del docente no son válidos.",
  INVALID_LICENSE: "Los datos de la licencia no son válidos.",
  INVALID_LICENSE_POLICY: "La política de la licencia no cambió.",
  INVALID_LICENSE_EXTENSION:
    "La nueva vigencia debe ser posterior a la vigencia actual.",
  INVALID_CODE_EXPIRY: "La expiración del código debe estar en el futuro.",
  LICENSE_REVOKED: "Una licencia revocada no puede modificarse.",
  INVALID_LICENSE_TRANSITION:
    "La transición de estado de la licencia no es válida.",
  INVALID_CODE_TRANSITION:
    "La transición de estado del código no es válida.",
  INVALID_ACTIVATION_TRANSITION:
    "La transición de estado del dispositivo no es válida.",
  CONFLICT: "Ya existe un registro con esos datos.",
  CANNOT_MODIFY_SELF: "No puedes modificar tu propia cuenta de administrador.",
  LAST_SUPER_ADMIN: "Debe permanecer al menos un super administrador activo.",
  PAYLOAD_TOO_LARGE: "El cuerpo de la solicitud excede el tamaño permitido.",
  UNSUPPORTED_MEDIA_TYPE: "El cuerpo de la solicitud debe ser JSON.",
  RATE_LIMITED: "Demasiados intentos. Inténtalo de nuevo más tarde.",
  INTERNAL_ERROR: "Ocurrió un error interno.",
  SERVICE_UNAVAILABLE: "El servicio no está disponible en este momento.",
};

/** Domain error codes raised by the licensing domain and their admin code. */
const DOMAIN_ERROR_CODES: Readonly<Record<string, AdminErrorCode>> = {
  TEACHER_NOT_FOUND: "TEACHER_NOT_FOUND",
  LICENSE_NOT_FOUND: "LICENSE_NOT_FOUND",
  ACTIVATION_CODE_NOT_FOUND: "ACTIVATION_CODE_NOT_FOUND",
  ACTIVATION_NOT_FOUND: "ACTIVATION_NOT_FOUND",
  INVALID_TEACHER: "INVALID_TEACHER",
  INVALID_LICENSE: "INVALID_LICENSE",
  INVALID_LICENSE_POLICY: "INVALID_LICENSE_POLICY",
  INVALID_LICENSE_EXTENSION: "INVALID_LICENSE_EXTENSION",
  INVALID_CODE_EXPIRY: "INVALID_CODE_EXPIRY",
  LICENSE_REVOKED: "LICENSE_REVOKED",
  INVALID_LICENSE_TRANSITION: "INVALID_LICENSE_TRANSITION",
  INVALID_CODE_TRANSITION: "INVALID_CODE_TRANSITION",
  INVALID_ACTIVATION_TRANSITION: "INVALID_ACTIVATION_TRANSITION",
};

export interface AdminErrorDetails {
  [key: string]: unknown;
}

/** Error with a stable machine code and a safe human message. */
export class AdminApiError extends Error {
  readonly code: AdminErrorCode;
  readonly status: number;
  readonly details?: AdminErrorDetails;
  readonly headers?: Record<string, string>;

  constructor(
    code: AdminErrorCode,
    details?: AdminErrorDetails,
    headers?: Record<string, string>,
  ) {
    super(ERROR_MESSAGE[code]);
    this.name = "AdminApiError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
    this.headers = headers;
  }
}

export function adminError(
  code: AdminErrorCode,
  details?: AdminErrorDetails,
  headers?: Record<string, string>,
): AdminApiError {
  return new AdminApiError(code, details, headers);
}

export function isAdminApiError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError;
}

/**
 * Converts any thrown value into a safe admin API error. Stack traces, SQL
 * text, hashes and secret values never reach the client.
 */
export function toAdminApiError(error: unknown): AdminApiError {
  if (isAdminApiError(error)) return error;

  if (error instanceof DomainError) {
    const mapped = DOMAIN_ERROR_CODES[error.code];
    return mapped ? adminError(mapped) : adminError("VALIDATION_ERROR");
  }

  if (isUniqueConstraintError(error)) {
    return adminError("CONFLICT");
  }

  return adminError("INTERNAL_ERROR");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    String((error as { code?: unknown }).code ?? "").startsWith(
      "SQLITE_CONSTRAINT_UNIQUE",
    )
  );
}
