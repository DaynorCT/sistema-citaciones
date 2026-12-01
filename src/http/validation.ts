import { adminError } from "@/http/errors";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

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
