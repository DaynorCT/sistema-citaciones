import argon2 from "argon2";

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 1_024;

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function assertPasswordIsAcceptable(password: string): void {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD must contain at least ${PASSWORD_MIN_LENGTH} characters.`,
    );
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD must contain at most ${PASSWORD_MAX_LENGTH} characters.`,
    );
  }

  if (password.trim().length === 0) {
    throw new Error("ADMIN_PASSWORD must not be blank.");
  }
}

/**
 * True when the password satisfies the administrator password policy.
 *
 * The API uses this predicate to answer with `VALIDATION_ERROR` before the
 * password reaches Argon2, so an invalid password never costs a hash and
 * never reaches the database.
 */
export function isPasswordAcceptable(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH &&
    password.trim().length > 0
  );
}

export async function hashPassword(password: string): Promise<string> {
  assertPasswordIsAcceptable(password);
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return argon2.verify(passwordHash, password);
}
