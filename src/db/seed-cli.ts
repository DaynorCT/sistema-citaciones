import { runBootstrapAdminCommand } from "@/auth/bootstrap-admin-command";

try {
  await runBootstrapAdminCommand();
} catch (error) {
  console.error(
    error instanceof Error
      ? `Database seed failed: ${error.message}`
      : "Database seed failed.",
  );
  process.exitCode = 1;
}
