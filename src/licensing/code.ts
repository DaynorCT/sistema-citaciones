import { createHmac, randomBytes } from "node:crypto";

/** Human-readable alphabet without visually ambiguous characters. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_GROUPS = 4;
const CODE_GROUP_LENGTH = 4;
const CODE_LENGTH = CODE_GROUPS * CODE_GROUP_LENGTH;
const TOKEN_BYTES = 32;
const MINIMUM_HASH_SECRET_BYTES = 32;

export const ACTIVATION_CODE_PATTERN = /^SIDN-[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){3}$/;

/**
 * Normalizes a code for hashing and lookup. Case and whitespace are not
 * significant; the SIDN prefix and group separators remain explicit.
 */
export function normalizeActivationCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function isActivationCode(code: string): boolean {
  return ACTIVATION_CODE_PATTERN.test(normalizeActivationCode(code));
}

/**
 * Generates a one-time activation code with 80 bits of entropy.
 * The plaintext exists only in the caller's create response.
 */
export function generateActivationCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let value = "";

  for (const byte of bytes) {
    value += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }

  return `SIDN-${value.match(/.{1,4}/g)!.join("-")}`;
}

/** Generates an opaque bearer credential with 256 bits of entropy. */
export function generateActivationToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function assertHashSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < MINIMUM_HASH_SECRET_BYTES) {
    throw new Error(
      `The activation hash secret must contain at least ${MINIMUM_HASH_SECRET_BYTES} bytes.`,
    );
  }
}

export function hashActivationCode(code: string, secret: string): string {
  assertHashSecret(secret);
  return keyedHash("activation-code", normalizeActivationCode(code), secret);
}

export function hashActivationToken(token: string, secret: string): string {
  assertHashSecret(secret);
  return keyedHash("activation-token", token, secret);
}

export function hashInstallationId(installationId: string, secret: string): string {
  assertHashSecret(secret);
  return keyedHash("installation-id", installationId, secret);
}

function keyedHash(scope: string, value: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(scope)
    .update("\0")
    .update(value)
    .digest("base64url");
}
