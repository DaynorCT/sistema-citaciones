import { isPasswordAcceptable } from "@/auth/password";

import { adminError } from "@/http/errors";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

/** Reads an optional string field and rejects empty or oversized values. */
export function optionalString(
  body: Record<string, unknown>,
  field: string,
  options: { maxLength?: number; allowEmpty?: boolean } = {},
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "string") {
    throw adminError("VALIDATION_ERROR", { field });
  }

  const trimmed = value.trim();
  if (!trimmed && !options.allowEmpty) {
    throw adminError("VALIDATION_ERROR", { field });
  }
  if (options.maxLength !== undefined && trimmed.length > options.maxLength) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return trimmed;
}

/** Reads a mandatory string field. */
export function requiredString(
  body: Record<string, unknown>,
  field: string,
  options: { maxLength?: number } = {},
): string {
  const value = optionalString(body, field, options);
  if (value === undefined) {
    throw adminError("VALIDATION_ERROR", { field });
  }
  return value;
}

/** Reads an optional email field and normalizes it to lowercase. */
export function optionalEmail(
  body: Record<string, unknown>,
  field: string,
): string | undefined | null {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (typeof value !== "string") {
    throw adminError("VALIDATION_ERROR", { field });
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    throw adminError("VALIDATION_ERROR", { field });
  }
  if (normalized.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(normalized)) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return normalized;
}

/** Reads an optional integer field inside an inclusive range. */
export function optionalInteger(
  body: Record<string, unknown>,
  field: string,
  range: { min: number; max: number },
): number | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw adminError("VALIDATION_ERROR", { field });
  }
  if (value < range.min || value > range.max) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return value;
}

/** Reads an optional ISO date field. */
export function optionalDate(
  body: Record<string, unknown>,
  field: string,
): Date | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "string") {
    throw adminError("VALIDATION_ERROR", { field });
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return parsed;
}

/** Reads an optional enum field. */
export function optionalEnum<T extends string>(
  body: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
): T | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return value as T;
}

/**
 * Requires an explicit `confirm: true` for destructive transitions.
 */
export function requireConfirmation(body: Record<string, unknown>): void {
  if (body.confirm !== true) {
    throw adminError("CONFIRMATION_REQUIRED");
  }
}

/**
 * Reads an optional administrator password.
 *
 * The password is used verbatim: it is never trimmed, because a credential
 * with surrounding spaces is a valid credential. The policy is checked before
 * Argon2 so an invalid password answers with `VALIDATION_ERROR` and never
 * reaches the database.
 */
export function optionalPassword(
  body: Record<string, unknown>,
  field = "password",
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "string" || !isPasswordAcceptable(value)) {
    throw adminError("VALIDATION_ERROR", { field });
  }

  return value;
}

/** Reads a mandatory administrator password with the password policy. */
export function requiredPassword(
  body: Record<string, unknown>,
  field = "password",
): string {
  const password = optionalPassword(body, field);
  if (password === undefined) {
    throw adminError("VALIDATION_ERROR", { field });
  }
  return password;
}
