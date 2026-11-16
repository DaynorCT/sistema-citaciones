import { createDatabase } from "./client";
import { runMigrations } from "./migrations";

async function main(): Promise<void> {
  const database = createDatabase();

  try {
    runMigrations(database.sqlite);
    console.log("Database migrations applied successfully.");
  } catch (error) {
    console.error(
      error instanceof Error
        ? `Database migration failed: ${error.message}`
        : "Database migration failed.",
    );
    process.exitCode = 1;
  } finally {
    database.close();
  }
}

await main();
