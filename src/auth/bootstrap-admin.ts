import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import type { AppDatabase } from "@/db/client";
import { administrators } from "@/db/schema";

import { assertPasswordIsAcceptable, hashPassword } from "./password";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 200;

export type BootstrapEnvironment = Readonly<
  Record<string, string | undefined>
>;

export interface BootstrapAdminInput {
  email: string;
  name: string;
  password: string;
}

export interface BootstrapAdminResult {
  id: string;
  email: string;
  name: string;
}

export function readBootstrapAdminInput(
  env: BootstrapEnvironment = process.env,
): BootstrapAdminInput {
  const email = env.ADMIN_EMAIL?.trim() ?? "";
  const name = env.ADMIN_NAME?.trim() ?? "";
  const password = env.ADMIN_PASSWORD ?? "";

  if (!email) {
    throw new Error("ADMIN_EMAIL is required.");
  }

  if (!name) {
    throw new Error("ADMIN_NAME is required.");
  }

  if (!password) {
    throw new Error("ADMIN_PASSWORD is required.");
  }

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }

  if (name.length > MAX_NAME_LENGTH) {
    throw new Error(
      `ADMIN_NAME must contain at most ${MAX_NAME_LENGTH} characters.`,
    );
  }

  assertPasswordIsAcceptable(password);

  return { email, name, password };
}

export async function bootstrapAdministrator(
  database: AppDatabase,
  input: BootstrapAdminInput,
): Promise<BootstrapAdminResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new Error("Administrator email must be a valid email address.");
  }

  if (!name || name.length > MAX_NAME_LENGTH) {
    throw new Error("Administrator name must contain 1 to 200 characters.");
  }

  assertPasswordIsAcceptable(input.password);

  const existing = database
    .select({ id: administrators.id })
    .from(administrators)
    .where(eq(administrators.email, email))
    .get();

  if (existing) {
    throw new Error(`Administrator ${email} already exists.`);
  }

  const passwordHash = await hashPassword(input.password);
  const id = randomUUID();

  try {
    database
      .insert(administrators)
      .values({
        id,
        email,
        name,
        passwordHash,
        role: "super_admin",
        status: "active",
      })
      .run();
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      String(error.code).startsWith("SQLITE_CONSTRAINT_UNIQUE")
    ) {
      throw new Error(`Administrator ${email} already exists.`);
    }

    throw error;
  }

  return { id, email, name };
}

export async function bootstrapAdminFromEnvironment(
  database: AppDatabase,
  env: BootstrapEnvironment = process.env,
): Promise<BootstrapAdminResult> {
  return bootstrapAdministrator(database, readBootstrapAdminInput(env));
}
