import { createDatabase } from "@/db/client";
import { runMigrations } from "@/db/migrations";

import {
  bootstrapAdministrator,
  readBootstrapAdminInput,
} from "./bootstrap-admin";

export async function runBootstrapAdminCommand(): Promise<void> {
  const input = readBootstrapAdminInput(process.env);
  const database = createDatabase();

  try {
    runMigrations(database.sqlite);
    const administrator = await bootstrapAdministrator(database.db, input);

    console.log(
      `Administrator bootstrapped successfully: ${administrator.email}`,
    );
  } finally {
    database.close();
  }
}
